/**
 * 散装提示词 / 语料 / 角色卡 / 世界书的导入。
 * 逻辑参考 cortico-world-humanlike-alont1 的 corpus/importers.ts（MIT），
 * 用纯 JS 重写，不引入依赖。
 */
import { byteLength } from '../model.js'

/** UTF-8 严格优先，其次 gb18030，最后 latin1。 */
export function decodeBytes(buf) {
  for (const enc of ['utf-8', 'gb18030']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(buf)
    } catch { /* 换下一种编码 */ }
  }
  return new TextDecoder('latin1').decode(buf)
}

const ext = (path) => String(path).toLowerCase().split('.').pop()

export function detectFormat(path, buf) {
  const e = ext(path)
  if (e === 'png') return 'png'
  if (e === 'jsonl' || e === 'ndjson') return 'jsonl'
  if (e === 'json') return 'json'
  if (e === 'csv' || e === 'tsv') return 'csv'
  if (e === 'md' || e === 'markdown') return 'markdown'
  if (e === 'txt' || e === 'log') return 'text'
  // 无扩展名时看内容
  const head = buf.subarray(0, 4).toString('latin1')
  if (head === '\x89PNG') return 'png'
  const text = decodeBytes(buf).trimStart()
  if (text.startsWith('{') || text.startsWith('[')) return 'json'
  return 'text'
}

const str = (v) => (typeof v === 'string' ? v.trim() : '')
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])

/** Character Card V1（扁平）与 V2（data 包裹）。 */
export function parseCardJson(obj) {
  if (!obj || typeof obj !== 'object') return null
  const v2 = obj.spec === 'chara_card_v2' || obj.spec === 'chara_card_v3' || (obj.data && typeof obj.data === 'object')
  const d = v2 ? obj.data : obj
  if (!d || typeof d !== 'object' || !str(d.name) && !str(d.description) && !str(d.personality)) return null
  const book = d.character_book && typeof d.character_book === 'object' ? d.character_book : null
  return {
    kind: 'card',
    name: str(d.name),
    description: str(d.description),
    personality: str(d.personality),
    scenario: str(d.scenario),
    firstMes: str(d.first_mes),
    mesExample: str(d.mes_example),
    systemPrompt: str(d.system_prompt),
    postHistory: str(d.post_history_instructions),
    creator: str(d.creator),
    tags: list(d.tags),
    alternateGreetings: list(d.alternate_greetings),
    lorebook: book,
    version: v2 ? str(obj.spec_version) || '2' : '1',
  }
}

/** SillyTavern World Info / Lorebook：entries 可以是对象或数组。 */
export function parseLorebookJson(obj) {
  if (!obj || typeof obj !== 'object') return null
  const raw = obj.entries ?? obj.originalData?.entries ?? obj.character_book?.entries
  if (!raw) return null
  const rows = Array.isArray(raw) ? raw : Object.values(raw)
  const entries = []
  for (const row of rows.slice(0, 2000)) {
    if (!row || typeof row !== 'object') continue
    const content = str(row.content).slice(0, 8000)
    if (!content) continue
    entries.push({
      keys: (Array.isArray(row.keys) ? row.keys : typeof row.key === 'string' ? row.key.split(',') : [])
        .map((k) => String(k).trim()).filter(Boolean).slice(0, 20),
      content,
      enabled: row.enabled !== false && row.disable !== true,
      constant: row.constant === true,
      order: Number.isFinite(row.order) ? row.order : 0,
      comment: str(row.comment),
    })
  }
  return entries.length ? { kind: 'lorebook', entries } : null
}

/** PNG 里的 tEXt / iTXt 文本块（zTXt 不支持）。 */
export function pngTextChunks(buf) {
  const out = {}
  if (buf.length < 8 || buf.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') return out
  let p = 8
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p)
    const type = buf.toString('latin1', p + 4, p + 8)
    const data = buf.subarray(p + 8, p + 8 + len)
    if (type === 'tEXt') {
      const z = data.indexOf(0)
      if (z > 0) out[data.toString('latin1', 0, z)] = data.subarray(z + 1).toString('latin1')
    } else if (type === 'iTXt') {
      const z = data.indexOf(0)
      if (z > 0) {
        const keyword = data.toString('latin1', 0, z)
        const compressed = data[z + 1] === 1
        if (!compressed) {
          let q = z + 3
          q = data.indexOf(0, q) + 1 // language
          q = data.indexOf(0, q) + 1 // translated keyword
          out[keyword] = data.subarray(q).toString('utf8')
        }
      }
    }
    if (type === 'IEND') break
    p += 12 + len
  }
  return out
}

export function cardFromPng(buf) {
  const chunks = pngTextChunks(buf)
  for (const key of ['ccv3', 'chara', 'character']) {
    const raw = chunks[key]
    if (!raw) continue
    try {
      return parseCardJson(JSON.parse(Buffer.from(raw, 'base64').toString('utf8')))
    } catch { /* 换下一个键 */ }
  }
  return null
}

/** `Name: text` / `[time] Name: text` / `{role, content}` 等聊天形状。 */
export function parseChatText(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim())
  const msgs = []
  for (const line of lines) {
    const m = /^(?:\[[^\]]{1,24}\]\s*)?([^:：]{1,40})[:：]\s*(.+)$/u.exec(line.trim())
    if (m) msgs.push({ speaker: m[1].trim(), text: m[2].trim() })
  }
  return msgs.length >= 3 ? msgs : null
}

export function csvToText(text) {
  const rows = String(text).split(/\r?\n/).filter((l) => l.trim())
  return rows.map((r) => r.split(/[,\t]/).map((c) => c.replace(/^"|"$/g, '').trim()).join(' · ')).join('\n')
}

/** 一行是「规则」还是「语料」的启发式。 */
export function classifyLine(line) {
  const bare = line.replace(/^\s*(?:[-*•]|\d+[.)、])\s*/, '').trim()
  if (!bare) return null
  if (/^(?:你是|她是|我叫|自称|名字|称呼|关系)/.test(bare)) return 'identity'
  if (/(?:必须|不得|不要|别|禁止|应当|一律|只|先|再|用|说|写|回答|保持|避免|停止|确认)/.test(bare)
    && bare.length <= 120) return 'rule'
  return 'corpus'
}

/** 单个文件的导入预览。 */
export function importFile(path, buf) {
  const format = detectFormat(path, buf)
  const warnings = []
  let card = null
  let lorebook = null
  let text = ''
  if (format === 'png') {
    card = cardFromPng(buf)
    if (!card) warnings.push('PNG 里没有可读的 chara/ccv3 文本块（zTXt 不支持）')
  } else {
    text = decodeBytes(buf)
    if (format === 'json') {
      try {
        const obj = JSON.parse(text)
        card = parseCardJson(obj)
        lorebook = card?.lorebook ? parseLorebookJson({ entries: card.lorebook.entries }) : parseLorebookJson(obj)
        if (!card && !lorebook) warnings.push('JSON 不是角色卡也不是世界书，按纯文本处理')
      } catch {
        warnings.push('JSON 解析失败，按纯文本处理')
      }
    } else if (format === 'jsonl') {
      text = text.split(/\r?\n/).filter(Boolean).map((l) => {
        try { return Object.values(JSON.parse(l)).filter((v) => typeof v === 'string').join(' · ') } catch { return l }
      }).join('\n')
    } else if (format === 'csv') {
      text = csvToText(text)
    }
  }
  return { path, format, bytes: byteLength(buf), card, lorebook, text, warnings }
}

/** 把一个导入预览归到 Taste 草稿字段。 */
export function draftFromPreview(preview) {
  const draft = { identity: [], rules: [], references: [], mapping: [], warnings: [...preview.warnings] }
  const where = preview.path
  // 包内文本不得含本机绝对路径（T-017）：索引里只用文件名。
  const label = String(where).replaceAll('\\', '/').split('/').pop()
  if (preview.card) {
    const c = preview.card
    if (c.name || c.personality) draft.identity.push([c.name, c.personality].filter(Boolean).join('：'))
    if (c.description) draft.identity.push(c.description)
    if (c.systemPrompt) draft.rules.push(c.systemPrompt)
    if (c.postHistory) draft.rules.push(c.postHistory)
    if (c.mesExample) draft.references.push({ location: label, content: '示例对话（未经原创化，只能进 references）', how: '按角色名检索' })
    draft.mapping.push({ source: where, target: 'identity.md / rules/', disposition: '保留', reason: '角色卡字段' })
  }
  if (preview.lorebook) {
    draft.references.push({ location: label, content: `世界书 ${preview.lorebook.entries.length} 条`, how: '按条目关键词检索' })
    draft.mapping.push({ source: where, target: 'references/index.md', disposition: '索引', reason: '世界书不打包体' })
  }
  if (preview.text) {
    for (const line of preview.text.split(/\r?\n/)) {
      const kind = classifyLine(line)
      if (kind === 'identity') draft.identity.push(line.trim())
      else if (kind === 'rule') draft.rules.push(line.trim())
      else if (kind === 'corpus') draft.references.push({ location: label, content: '语料正文', how: '按关键词检索' })
    }
    draft.mapping.push({ source: where, target: '按行分类', disposition: '保留', reason: '启发式分类，需人工复核' })
  }
  return draft
}
