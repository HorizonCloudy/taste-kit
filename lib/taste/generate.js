/** A · 从需求生成一个新的 Taste 包。 */
import {
  FORMAT, IDENTITY, MANIFEST, README, REFERENCES, RULE_FILES, STATE, VOICE_FILES,
} from './model.js'
import { validatePackage } from './validate.js'

export const DEFAULT_TRANSPARENCY = {
  extraModelCalls: false,
  network: false,
  stores: ['无'],
  delete: '删掉 TASTE.zip 导入目录即可完全移除',
}

export const RULE_TITLES = {
  'rules/style.md': '语气',
  'rules/questions.md': '提问',
  'rules/facts.md': '事实',
  'rules/boundaries.md': '边界',
}

const lines = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : [])
  .map((s) => String(s).trim())
  .filter(Boolean)

function defaultReadme(req) {
  return [
    `# ${req.name}`,
    '',
    'Taste 人味配置包（taste-v1）。导入后按 manifest 的段拼装：常驻段每轮生效，voice 段按场合加载，state 模板每轮拼在最末。',
    '',
    '## 怎么用',
    '',
    '1. 把 TASTE.zip 交给支持 taste-v1 的导入器（或本项目的 `taste import`）。',
    '2. 导入器会逐段报告字数、加载方式与 manifest 的透明字段。',
    '3. 不要的段可以在导入器里单独停用。',
    '',
    '## 怎么删',
    '',
    '删除导入目录即可完全移除；本包不写任何隐藏状态。',
  ].join('\n')
}

/** 把需求对象变成 {manifest, files}。 */
export function buildPackage(req = {}) {
  const name = String(req.name ?? '').trim() || '未命名 Taste 包'
  const files = new Map()
  const put = (path, text) => files.set(path, Buffer.from(String(text).replace(/\s+$/, '') + '\n', 'utf8'))

  put(IDENTITY, req.identity ?? '')
  const rules = req.rules && typeof req.rules === 'object' ? req.rules : {}
  for (const path of RULE_FILES) {
    const key = path.slice('rules/'.length, -'.md'.length)
    const body = lines(rules[key] ?? req.rules?.[path])
    put(path, `# ${RULE_TITLES[path]}\n` + body.map((l) => (l.startsWith('- ') ? l : '- ' + l)).join('\n'))
  }
  for (const path of VOICE_FILES) {
    const key = path.slice('voice/'.length, -'.md'.length)
    const body = lines(req.voice?.[key])
    if (body.length) put(path, body.join('\n'))
  }
  put(STATE, req.state?.template ?? req.state ?? '')
  const refs = Array.isArray(req.references) ? req.references : []
  put(REFERENCES, ['# 参考索引', '', ...refs.map((r) =>
    typeof r === 'string' ? `- ${r}` : `- ${r.location} · ${r.content ?? ''} · ${r.how ?? '按关键词检索'}`)].join('\n'))

  const segments = [
    { file: IDENTITY, always: true, maxBytes: 600 },
    ...RULE_FILES.map((file) => ({ file, always: true, maxBytes: 1024 })),
    ...VOICE_FILES.filter((f) => files.has(f)).map((file) => ({ file, scene: file.split('/')[1].slice(0, -3), maxBytes: 2048 })),
    { file: STATE, always: true, maxBytes: 900 },
  ]
  const manifest = {
    format: FORMAT,
    name,
    version: String(req.version ?? '1.0.0'),
    ...(req.author ? { author: String(req.author) } : {}),
    ...(req.compatible ? { compatible: req.compatible } : {}),
    segments,
    transparency: { ...DEFAULT_TRANSPARENCY, ...(req.transparency ?? {}) },
  }
  put(MANIFEST, JSON.stringify(manifest, null, 2))
  put(README, req.readme ?? defaultReadme({ ...req, name }))
  return { manifest, files }
}

export function generatePackage(req) {
  const pkg = buildPackage(req)
  const { ok, issues } = validatePackage(pkg)
  return { pkg, ok, issues }
}
