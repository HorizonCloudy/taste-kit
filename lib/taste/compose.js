/** 按规范第 7 节拼装提示词，并提供导入前的逐段概览。 */
import { MANIFEST, README, REFERENCES, STATE, countChars, segmentsOf, textOf } from './model.js'

export function compose(pkg, { scene = 'private', state = {} } = {}) {
  const included = []
  const missing = []
  const parts = []
  for (const seg of segmentsOf(pkg.manifest)) {
    const active = seg.always === true || seg.scene === scene
    if (!active) continue
    let text = textOf(pkg, seg.file)
    if (text === undefined) continue
    if (seg.file === STATE) {
      text = text.replace(/\{\{([^{}]+)\}\}/g, (_, raw) => {
        const key = raw.trim()
        if (Object.hasOwn(state, key)) return String(state[key])
        missing.push(key)
        return ''
      })
    }
    included.push(seg.file)
    const trimmed = text.trim()
    if (trimmed) parts.push(trimmed)
  }
  const text = parts.join('\n\n')
  return { text, included, missing, chars: countChars(text) }
}

/** 导入/导出时给用户看的段概览（规范第 10 节）。 */
export function describePackage(pkg) {
  const segments = segmentsOf(pkg.manifest).map((seg) => {
    const text = textOf(pkg, seg.file) ?? ''
    return {
      file: seg.file,
      mode: seg.always === true ? 'always' : `scene:${seg.scene}`,
      chars: countChars(text),
      bytes: Buffer.byteLength(text, 'utf8'),
      maxBytes: seg.maxBytes,
    }
  })
  const always = segments.filter((s) => s.mode === 'always')
  return {
    name: pkg.manifest.name,
    version: pkg.manifest.version,
    format: pkg.manifest.format,
    alwaysChars: always.reduce((n, s) => n + s.chars, 0),
    alwaysBudget: 3500,
    segments,
    transparency: pkg.manifest.transparency,
    extraFiles: [...pkg.files.keys()].filter((p) => p !== MANIFEST && !segments.some((s) => s.file === p)),
    hasReadme: pkg.files.has(README),
    hasReferences: pkg.files.has(REFERENCES),
  }
}
