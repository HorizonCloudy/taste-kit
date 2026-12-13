/** flos 四件套 → Taste 草稿。常驻规则进 rules，协议与语料只进 references 索引。 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { byteLength, countChars } from '../model.js'

export const FLOS_FILES = {
  constitution: 'CONSTITUTION.md',
  protocols: 'RUNTIME_PROTOCOLS.md',
  expression: 'B表达参考.md',
  corpus: '对话语感参考.md',
}

export function isFlosDir(dir) {
  return existsSync(join(dir, FLOS_FILES.constitution)) && existsSync(join(dir, FLOS_FILES.protocols))
}

const RULE_HINT = /(?:必须|不得|不要|别|禁止|应当|一律|只用|只在|先|再|保持|避免|停止|确认|不[把将让给]|要[把将用])/
const NEG = /(?:不要|不得|别|禁止|不|无需|不必)/
const QUESTION = /(?:问|提问|追问)/
const FACT = /(?:事实|来源|确认|核验|记录|证据)/
const BOUNDARY = /(?:停|边界|权限|撤权|隐私|授权|安全)/

const sentences = (text) => text.replace(/\r/g, '').split(/(?<=[。！？!?])|\n+/u).map((s) => s.trim()).filter(Boolean)
const norm = (s) => s.replace(/[\s。！？!?，,、；;：:「」『』“”"']/g, '')

function headings(text) {
  const out = []
  for (const line of text.split(/\r?\n/)) {
    const m = /^(#{2,3})\s+(.+)$/.exec(line)
    if (m) out.push({ level: m[1].length, title: m[2].trim() })
  }
  return out
}

function route(line) {
  if (QUESTION.test(line)) return 'questions'
  if (FACT.test(line)) return 'facts'
  if (BOUNDARY.test(line)) return 'boundaries'
  return 'style'
}

/** 同义句去重，保留首次出现。 */
function dedupe(items) {
  const seen = new Set()
  const out = []
  const merged = []
  for (const s of items) {
    const key = norm(s)
    if (seen.has(key)) { merged.push(s); continue }
    seen.add(key)
    out.push(s)
  }
  return { out, merged }
}

/** 冲突探测：同一对象一处禁止、一处允许时才报。 */
export function detectConflicts(rules) {
  const flat = []
  for (const [file, list] of Object.entries(rules)) for (const text of list) flat.push({ file, text })
  const NEGATED = /(?:不要|不得|别|禁止|不必|无需|不能)([\u4e00-\u9fff]{2,8})/g
  const conflicts = []
  const seen = new Set()
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      const a = flat[i]
      const b = flat[j]
      if (NEG.test(a.text) === NEG.test(b.text)) continue
      const [neg, pos] = NEG.test(a.text) ? [a, b] : [b, a]
      const objects = [...neg.text.matchAll(NEGATED)].map((m) => m[1])
      const hit = objects.find((o) => pos.text.includes(o))
      if (!hit) continue
      const key = neg.text + '|' + pos.text
      if (seen.has(key)) continue
      seen.add(key)
      conflicts.push({
        a: neg.text.slice(0, 60), b: pos.text.slice(0, 60),
        sourceA: neg.file, sourceB: pos.file,
        suggestion: '人工决定保留哪条，或改写为有条件的两条',
      })
    }
  }
  return conflicts.slice(0, 20)
}

const CAPS = { 'rules/style.md': 1024, 'rules/questions.md': 1024, 'rules/facts.md': 1024, 'rules/boundaries.md': 1024 }
const TARGET = { style: 'rules/style.md', questions: 'rules/questions.md', facts: 'rules/facts.md', boundaries: 'rules/boundaries.md' }

export function importFlos(dir, opts = {}) {
  const read = (name) => {
    try { return readFileSync(join(dir, name), 'utf8') } catch { return '' }
  }
  const constitution = read(FLOS_FILES.constitution)
  const protocols = read(FLOS_FILES.protocols)
  const expression = read(FLOS_FILES.expression)
  const corpus = read(FLOS_FILES.corpus)

  const mapping = []
  const references = []
  const warnings = []
  const collected = { style: [], questions: [], facts: [], boundaries: [] }

  // 身份：只取「你是谁」一节的直接事实句
  const who = /^##\s*01[｜|]?\s*你是谁/m.exec(constitution)
  let whoBlock = ''
  if (who) {
    const next = constitution.indexOf('\n## ', who.index + 3)
    whoBlock = constitution.slice(who.index, next < 0 ? undefined : next)
  }
  const identitySentences = sentences(whoBlock).filter((s) => /(?:你是|自称|称呼|叫她|名字)/.test(s) && countChars(s) <= 120)
  let identity = identitySentences.join('').slice(0, 200)
  if (!identity) { identity = '中文角色，第一人称「我」。'; warnings.push('没有从 CONSTITUTION 提取到身份句，用了占位。') }

  const allText = [constitution, expression].join('\n\n')
  for (const s of sentences(allText)) {
    if (s.length < 6 || s.length > 160) continue
    if (/^#/.test(s)) continue
    if (RULE_HINT.test(s)) collected[route(s)].push(s)
  }

  const rules = {}
  for (const [key, file] of Object.entries(TARGET)) {
    const { out, merged } = dedupe(collected[key])
    const kept = []
    let bytes = byteLength('# x\n')
    for (const line of out) {
      const add = byteLength('- ' + line + '\n')
      if (bytes + add > CAPS[file]) continue
      kept.push(line)
      bytes += add
    }
    rules[file] = kept
    mapping.push({
      source: 'flos-taste（CONSTITUTION/B表达参考）', target: file,
      disposition: kept.length ? '保留' : '空', reason: `${kept.length} 条可判对错规则` +
        (out.length > kept.length ? `，${out.length - kept.length} 条超预算移到 references` : '') +
        (merged.length ? `，合并重复 ${merged.length} 条` : ''),
    })
  }

  // 协议：只建索引
  const protoHeads = headings(protocols)
  if (protoHeads.length) {
    references.push({
      location: `flos-taste/${FLOS_FILES.protocols}`,
      content: `${protoHeads.filter((h) => h.level === 2).length} 个模块：` + protoHeads.filter((h) => h.level === 2).map((h) => h.title).join('、').slice(0, 160),
      how: '按二级标题 grep，再按行读取对应小节',
    })
    mapping.push({ source: `flos-taste/${FLOS_FILES.protocols}`, target: 'references/index.md', disposition: '索引', reason: '场景细则不常驻，不打包体' })
  }
  // 人格全文与表达参考：超预算部分留索引
  references.push({
    location: `flos-taste/${FLOS_FILES.constitution}`,
    content: '核心人格全文（含已提取的规则之外的性格与审美描述）',
    how: '按二级标题 grep',
  })
  if (expression) {
    references.push({ location: `flos-taste/${FLOS_FILES.expression}`, content: '表达参考全文', how: '按段落关键词检索' })
    mapping.push({ source: `flos-taste/${FLOS_FILES.expression}`, target: 'rules/style.md + references/index.md', disposition: '保留 / 索引', reason: '可判对错的句子进 rules，其余留索引' })
  }
  if (corpus) {
    const corpusLines = corpus.split(/\r?\n/).filter(Boolean).length
    references.push({
      location: `flos-taste/${FLOS_FILES.corpus}`,
      content: `对话语感参考 ${corpusLines} 行（${countChars(corpus)} 字，训练候选语料）`,
      how: '按场景编号 Sxxx 或标题关键词检索；不得作为常驻提示词',
    })
    mapping.push({ source: `flos-taste/${FLOS_FILES.corpus}`, target: 'references/index.md', disposition: '索引', reason: '长语料不打包体；口风样本必须原创，未复制任何原句' })
    warnings.push('对话语感参考只登记索引；voice/*.md 留空待人工原创例句。')
  }

  const conflicts = detectConflicts({ 'rules/style.md': rules['rules/style.md'], 'rules/questions.md': rules['rules/questions.md'], 'rules/facts.md': rules['rules/facts.md'], 'rules/boundaries.md': rules['rules/boundaries.md'] })

  return {
    identity,
    rules,
    voice: {},
    state: '对方：{{nickname}}\n场合：{{scene}}\n刚收到：{{last_message}}\n此刻情绪：{{mood}}',
    references,
    mapping,
    conflicts,
    warnings,
    transparency: {
      extraModelCalls: false,
      network: false,
      stores: ['无（Taste 包是纯文本）'],
      delete: '删掉 TASTE.zip 导入目录即可完全移除；原 flos 文件不属于本包',
    },
  }
}
