/** Taste 包模型：manifest 解析、包读写、文本工具。 */
import { readZip, writeZip } from './zip.js'

export const FORMAT = 'taste-v1'
export const SCENES = ['group', 'private', 'work']
export const RULE_FILES = ['rules/style.md', 'rules/questions.md', 'rules/facts.md', 'rules/boundaries.md']
export const VOICE_FILES = ['voice/group.md', 'voice/private.md', 'voice/work.md']
export const IDENTITY = 'identity.md'
export const STATE = 'state/template.md'
export const REFERENCES = 'references/index.md'
export const README = 'README.md'
export const MANIFEST = 'manifest.json'
/** 允许存在但不必声明为段的辅助文件。 */
export const AUX_FILES = new Set([MANIFEST, README, REFERENCES])

export const countChars = (text) => [...String(text)].length
export const byteLength = (text) => Buffer.byteLength(String(text), 'utf8')

const decoder = new TextDecoder('utf-8', { fatal: true })

/** 严格 UTF-8 解码；不是文本时返回 null。 */
export function asText(buf) {
  try {
    return decoder.decode(buf)
  } catch {
    return null
  }
}

/** @returns {{manifest: object, files: Map<string, Buffer>}} */
export function loadPackage(zipBytes) {
  const files = readZip(zipBytes)
  // 允许整个包包在一层目录里？规范要求根目录，但为了宽容导入，只有唯一 manifest 时接受。
  let manifestPath = [...files.keys()].find((k) => k === MANIFEST)
  let prefix = ''
  if (!manifestPath) {
    const nested = [...files.keys()].filter((k) => k.endsWith('/' + MANIFEST))
    if (nested.length === 1) {
      prefix = nested[0].slice(0, -MANIFEST.length)
      manifestPath = nested[0]
    }
  }
  if (!manifestPath) throw Object.assign(new Error('根目录缺少 manifest.json'), { code: 'T-001' })
  let manifest
  try {
    manifest = JSON.parse(asText(files.get(manifestPath)) ?? '')
  } catch {
    throw Object.assign(new Error('manifest.json 不是合法的 UTF-8 JSON'), { code: 'T-001' })
  }
  if (prefix) {
    const shifted = new Map()
    for (const [path, data] of files) shifted.set(path.slice(prefix.length), data)
    return { manifest, files: shifted }
  }
  return { manifest, files }
}

export function packageFromFiles(files, manifest) {
  const map = new Map()
  for (const [path, data] of Object.entries(files)) map.set(path, Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8'))
  return { manifest: manifest ?? JSON.parse(asText(map.get(MANIFEST)) ?? '{}'), files: map }
}

export function savePackage(pkg) {
  const entries = [{ path: MANIFEST, data: JSON.stringify(pkg.manifest, null, 2) + '\n' }]
  for (const [path, data] of [...pkg.files.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (path === MANIFEST) continue
    entries.push({ path, data })
  }
  return writeZip(entries)
}

export function textOf(pkg, path) {
  const data = pkg.files.get(path)
  return data === undefined ? undefined : asText(data)
}

export function segmentsOf(manifest) {
  return Array.isArray(manifest?.segments) ? manifest.segments : []
}

export function isAlways(seg) {
  return seg?.always === true
}

export function isScene(seg) {
  return typeof seg?.scene === 'string'
}

/** 语义化版本（允许预发布后缀）。 */
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/
