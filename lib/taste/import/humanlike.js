/**
 * 旧人味包 / 运行数据 → Taste 草稿。
 * 只做聚合统计：口风样本绝不复制原文，voice/*.md 留给人工原创。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { countChars } from '../model.js'

/** 与 world 的 voice/frequency.ts 同口径的常见虚词表。 */
export const FUNCTION_WORDS = ['就', '很', '了', '还', '其实', '毕竟', '嘛', '吧', '呀', '啊', '哈', '倒是', '反正']
const STATE_KEYS = [
  ['affinity', '关系', '{{affinity}}'],
  ['feeling', '情绪', '{{feeling}}'],
  ['pulse', '心境', '{{mood}}'],
  ['life', '作息', '{{life}}'],
  ['mind', '惦记', '{{mind}}'],
  ['together', '经历', '{{together}}'],
  ['voice', '口风', '{{voice}}'],
]

const readJson = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}
const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0)

export function isHumanlikeDataDir(dir) {
  return ['custom.json', 'voice.json', 'affinity.json', 'feeling.json'].some((f) => existsSync(join(dir, f)))
}

function voiceStats(samples) {
  const total = samples.reduce((n, s) => n + countChars(s), 0)
  const short = samples.filter((s) => countChars(s) <= 12).length
  const noEnd = samples.filter((s) => !/[。.!！?？]$/.test(s)).length
  const words = FUNCTION_WORDS
    .map((w) => ({ w, n: samples.reduce((acc, s) => acc + (s.includes(w) ? 1 : 0), 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => x.w)
  return { count: samples.length, avg: Math.round(total / samples.length), shortPct: pct(short, samples.length), noEndPct: pct(noEnd, samples.length), words }
}

export function importHumanlike(dir) {
  const custom = readJson(join(dir, 'custom.json'))
  const voice = readJson(join(dir, 'voice.json'))
  const mapping = []
  const references = []
  const warnings = []
  const rules = { style: [], questions: [], facts: [], boundaries: [] }
  const enabled = []

  if (custom && typeof custom === 'object') {
    const texts = []
    if (typeof custom.customPrompt === 'string' && custom.customPrompt.trim()) texts.push(custom.customPrompt.trim())
    for (const mod of Array.isArray(custom.modules) ? custom.modules : []) {
      if (mod?.enabled && typeof mod.content === 'string' && mod.content.trim()) {
        texts.push(`# ${mod.title ?? mod.id}\n${mod.content.trim()}`)
        enabled.push(mod.title ?? mod.id)
      }
    }
    for (const text of texts) {
      for (const line of text.split(/\r?\n/)) {
        const bare = line.replace(/^\s*(?:[-*•]|\d+[.)、])\s*/, '').trim()
        if (!bare || bare.startsWith('#')) continue
        const target = /(?:问|追问)/.test(bare) ? 'questions'
          : /(?:事实|来源|确认|核验)/.test(bare) ? 'facts'
            : /(?:停|边界|隐私|授权)/.test(bare) ? 'boundaries' : 'style'
        rules[target].push(bare)
      }
    }
    mapping.push({
      source: 'custom.json', target: 'rules/',
      disposition: texts.length ? '保留' : '空',
      reason: `${texts.length} 段自定义提示词，按行归类`,
    })
  } else warnings.push('没有 custom.json，规则为空。')

  if (voice?.scenes && typeof voice.scenes === 'object') {
    for (const [scene, pack] of Object.entries(voice.scenes)) {
      const samples = Array.isArray(pack?.samples) ? pack.samples.filter((s) => typeof s === 'string' && s.trim()) : []
      if (!samples.length) continue
      const st = voiceStats(samples)
      references.push({
        location: `voice.json · 场合 ${scene}`,
        content: `口风统计：${st.count} 句，均长 ${st.avg} 字，短句 ${st.shortPct}%，不点句尾 ${st.noEndPct}%${st.words.length ? '，常见虚词 ' + st.words.join('/') : ''}`,
        how: '只用统计；原句留在原数据目录，不打包',
      })
    }
    mapping.push({ source: 'voice.json', target: 'references/index.md', disposition: '索引', reason: '口风样本必须原创，未复制任何原句' })
    warnings.push('voice/*.md 未生成：需要人工写 10–15 句原创例句。')
  }

  const present = STATE_KEYS.filter(([key]) => existsSync(join(dir, key + '.json'))).map(([key, label, ph]) => ({ key, label, ph }))
  const state = ['场合：{{scene}}', '对方：{{nickname}}', '刚收到：{{last_message}}',
    ...present.map((p) => `${p.label}：${p.ph}`)].join('\n')

  return {
    identity: '',
    rules,
    voice: {},
    state,
    references,
    mapping,
    conflicts: [],
    warnings: [...warnings, 'identity.md 为空，需要人工补一句事实身份。'],
    transparency: {
      extraModelCalls: false,
      network: false,
      stores: ['humanlike/ 数据目录（原样保留，不由本包写入）'],
      delete: '删掉 TASTE.zip 导入目录即可完全移除；原 humanlike 数据目录不受影响',
    },
    modules: present.map((p) => p.key),
    enabledModules: enabled,
  }
}
