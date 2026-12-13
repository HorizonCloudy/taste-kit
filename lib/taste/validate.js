/** 规范第 11 节的校验规则实现。 */
import {
  README, REFERENCES, STATE, IDENTITY, MANIFEST, RULE_FILES, VOICE_FILES, SCENES, SEMVER,
  asText, byteLength, countChars, segmentsOf,
} from './model.js'

const ABS_PATH = /(?:^|[\s("'`：:（])(?:[A-Za-z]:[\\/]|\/(?:home|Users|usr|etc|var|opt|mnt|root)\/|\\\\[A-Za-z0-9_.-]+\\[A-Za-z0-9_.$-]+)/
const SECRET = /(?:sk-[A-Za-z0-9_-]{16,}|(?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?[^\s"']{8,}|BEGIN [A-Z ]*PRIVATE KEY|Bearer\s+[A-Za-z0-9._~+/-]{20,})/i
const ADJECTIVE_ONLY = /^(?:请|要|应该|应当|必须|可以)?\s*(?:更|再)?(?:自然|温柔|真诚|有温度|有感情|像人|有趣|细腻|可爱|活泼|生动|贴心)(?:一点|一些|点|些)?[。！!]?$/

const levelOf = (code) => (['T-013', 'T-016', 'T-021', 'T-022', 'T-023'].includes(code) ? 'warning' : 'error')

function issue(code, message, file) {
  return { code, level: levelOf(code), message, ...(file ? { file } : {}) }
}

export function countSentences(text) {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/[。！？!?…]+/))
    .map((s) => s.trim())
    .filter(Boolean).length
}

export function validatePackage(pkg) {
  const issues = []
  const { manifest, files } = pkg
  const m = manifest && typeof manifest === 'object' ? manifest : {}

  if (!files.has(MANIFEST)) issues.push(issue('T-001', '缺少 manifest.json', MANIFEST))
  if (m.format !== 'taste-v1') issues.push(issue('T-002', `format 必须是 taste-v1，实际是 ${JSON.stringify(m.format)}`, MANIFEST))
  if (typeof m.name !== 'string' || !m.name.trim()) issues.push(issue('T-003', 'name 不能为空', MANIFEST))
  if (typeof m.version !== 'string' || !SEMVER.test(m.version)) issues.push(issue('T-003', 'version 必须是 MAJOR.MINOR.PATCH', MANIFEST))

  const segments = segmentsOf(m)
  if (!segments.length) issues.push(issue('T-006', 'segments 必须是非空数组', MANIFEST))
  const seen = new Set()
  let alwaysChars = 0
  for (const seg of segments) {
    const file = typeof seg?.file === 'string' ? seg.file : ''
    if (!file) {
      issues.push(issue('T-004', '段缺少 file', MANIFEST))
      continue
    }
    if (seen.has(file)) issues.push(issue('T-005', `文件被重复声明：${file}`, file))
    seen.add(file)
    const data = files.get(file)
    if (!data) {
      issues.push(issue('T-004', `段引用的文件不在包内：${file}`, file))
      continue
    }
    const hasAlways = seg.always === true
    const hasScene = typeof seg.scene === 'string'
    if (hasAlways === hasScene) issues.push(issue('T-006', `段必须恰有 always 或 scene 之一：${file}`, file))
    if (hasScene && !SCENES.includes(seg.scene)) issues.push(issue('T-007', `未知场景 ${JSON.stringify(seg.scene)}：${file}`, file))
    if (!Number.isInteger(seg.maxBytes) || seg.maxBytes < 1) issues.push(issue('T-008', `maxBytes 必须是正整数：${file}`, file))
    else if (data.length > seg.maxBytes) issues.push(issue('T-009', `${file} 有 ${data.length} 字节，超过 maxBytes ${seg.maxBytes}`, file))
    if (hasAlways) {
      const text = asText(data)
      if (text !== null) alwaysChars += countChars(text)
    }
  }
  if (alwaysChars > 3500) issues.push(issue('T-010', `always 段合计 ${alwaysChars} 字，超过 3500`, MANIFEST))

  for (const [path, data] of files) {
    const text = asText(data)
    if (text === null) {
      issues.push(issue('T-019', `不是 UTF-8 文本：${path}`, path))
      continue
    }
    if (ABS_PATH.test(text)) issues.push(issue('T-017', `含本机绝对路径：${path}`, path))
    if (SECRET.test(text)) issues.push(issue('T-018', `疑似含凭据或密钥：${path}`, path))
  }

  const identity = files.get(IDENTITY)
  if (identity) {
    const n = countChars(asText(identity) ?? '')
    if (n > 200) issues.push(issue('T-011', `${IDENTITY} 有 ${n} 字，超过 200`, IDENTITY))
  }
  for (const path of RULE_FILES) {
    const data = files.get(path)
    if (!data) continue
    if (data.length > 1024) issues.push(issue('T-012', `${path} 有 ${data.length} 字节，超过 1024`, path))
    const text = asText(data) ?? ''
    for (const [i, line] of text.split(/\r?\n/).entries()) {
      const bare = line.replace(/^\s*(?:[-*•]|\d+[.)、])\s*/, '').trim()
      if (!bare || bare.startsWith('#')) continue
      if (ADJECTIVE_ONLY.test(bare)) issues.push(issue('T-016', `${path}:${i + 1} 只是形容词要求，无法判对错：「${bare}」`, path))
    }
  }
  for (const path of VOICE_FILES) {
    const data = files.get(path)
    if (!data) continue
    const n = countSentences(asText(data) ?? '')
    if (n < 10 || n > 15) issues.push(issue('T-013', `${path} 有 ${n} 句，建议 10–15 句`, path))
  }
  const state = files.get(STATE)
  if (state) {
    const text = asText(state) ?? ''
    const n = countChars(text)
    if (n > 300) issues.push(issue('T-014', `${STATE} 有 ${n} 字，超过 300`, STATE))
    if (!/\{\{[^{}]+\}\}/.test(text)) issues.push(issue('T-014', `${STATE} 没有 {{占位符}}`, STATE))
  }
  const last = segments.at(-1)
  if (!last || last.file !== STATE || last.always !== true) issues.push(issue('T-020', `${STATE} 必须是最后一个 always 段`, MANIFEST))

  const tr = m.transparency
  if (!tr || typeof tr !== 'object') issues.push(issue('T-015', '缺少 transparency', MANIFEST))
  else {
    if (typeof tr.extraModelCalls !== 'boolean') issues.push(issue('T-015', 'transparency.extraModelCalls 必须是布尔', MANIFEST))
    if (typeof tr.network !== 'boolean') issues.push(issue('T-015', 'transparency.network 必须是布尔', MANIFEST))
    if (!Array.isArray(tr.stores) || tr.stores.some((s) => typeof s !== 'string')) issues.push(issue('T-015', 'transparency.stores 必须是字符串数组', MANIFEST))
    if (typeof tr.delete !== 'string' || !tr.delete.trim()) issues.push(issue('T-015', 'transparency.delete 必须是非空字符串', MANIFEST))
  }

  const refs = files.get(REFERENCES)
  if (refs) {
    const text = asText(refs) ?? ''
    const longLine = text.split(/\r?\n/).some((l) => countChars(l) > 500)
    if (countChars(text) > 8000 || longLine) issues.push(issue('T-021', `${REFERENCES} 疑似内联语料，应只写索引`, REFERENCES))
  }
  if (!files.has(README)) issues.push(issue('T-022', '缺少 README.md', README))

  const allowed = new Set([MANIFEST, README, REFERENCES])
  for (const path of files.keys()) {
    if (allowed.has(path) || seen.has(path)) continue
    issues.push(issue('T-023', `未声明的文件：${path}`, path))
  }

  issues.sort((a, b) => a.code.localeCompare(b.code))
  return { ok: !issues.some((i) => i.level === 'error'), issues }
}

export function summarize(issues) {
  const errors = issues.filter((i) => i.level === 'error').length
  const warnings = issues.length - errors
  return `${errors} error / ${warnings} warning`
}
