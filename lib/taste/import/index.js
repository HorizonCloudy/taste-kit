/** 格式探测与分发：flos 四件套 / 旧人味包 / 散装文件 / 已经是 Taste 包。 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { generatePackage } from '../generate.js'
import { loadPackage, segmentsOf } from '../model.js'
import { validatePackage } from '../validate.js'
import { detectConflicts, importFlos, isFlosDir } from './flos.js'
import { importHumanlike, isHumanlikeDataDir } from './humanlike.js'
import { draftFromPreview, importFile } from './loose.js'

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.zcode', '.dsh-test-home'])

export function walkFiles(dir, out = [], depth = 0) {
  if (depth > 4 || out.length > 500) return out
  let entries = []
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return out }
  for (const e of entries) {
    if (e.name.startsWith('.') && depth === 0) continue
    const p = join(dir, e.name)
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walkFiles(p, out, depth + 1) }
    else if (e.isFile() && statSync(p).size < 8 * 1024 * 1024) out.push(p)
    if (out.length > 500) break
  }
  return out
}

export function emptyDraft() {
  return {
    identity: '', rules: { style: [], questions: [], facts: [], boundaries: [] }, voice: {},
    state: '', references: [], mapping: [], conflicts: [], warnings: [],
    transparency: { extraModelCalls: false, network: false, stores: [], delete: '' },
  }
}

export function mergeDrafts(drafts) {
  const out = emptyDraft()
  for (const d of drafts) {
    if (!out.identity && d.identity) out.identity = d.identity
    for (const key of Object.keys(out.rules)) out.rules[key].push(...(d.rules?.[key] ?? []))
    for (const [scene, list] of Object.entries(d.voice ?? {})) (out.voice[scene] ??= []).push(...list)
    if (!out.state && d.state) out.state = d.state
    out.references.push(...(d.references ?? []))
    out.mapping.push(...(d.mapping ?? []))
    out.conflicts.push(...(d.conflicts ?? []))
    out.warnings.push(...(d.warnings ?? []))
    const t = d.transparency ?? {}
    out.transparency.extraModelCalls ||= t.extraModelCalls === true
    out.transparency.network ||= t.network === true
    for (const s of t.stores ?? []) if (!out.transparency.stores.includes(s)) out.transparency.stores.push(s)
    if (!out.transparency.delete && t.delete) out.transparency.delete = t.delete
  }
  if (!out.transparency.stores.length) out.transparency.stores.push('无')
  if (!out.transparency.delete) out.transparency.delete = '删掉 TASTE.zip 导入目录即可完全移除'
  return out
}

function looseDraft(path) {
  const preview = importFile(path, readFileSync(path))
  const d = draftFromPreview(preview)
  return {
    identity: d.identity.join('；').slice(0, 200),
    rules: { style: d.rules, questions: [], facts: [], boundaries: [] },
    voice: {},
    state: '',
    references: d.references,
    mapping: d.mapping,
    conflicts: [],
    warnings: d.warnings,
    transparency: { extraModelCalls: false, network: false, stores: [], delete: '' },
    kind: preview.card ? 'card' : preview.lorebook ? 'lorebook' : 'loose',
  }
}

/**
 * 把一组路径转成 Taste 包。
 * @returns {{kind: string, pkg?: object, issues?: object[], report?: object, existing?: boolean}}
 */
export function convert(inputs, opts = {}) {
  const list = (Array.isArray(inputs) ? inputs : [inputs]).filter(Boolean)
  const drafts = []
  const kinds = new Set()
  for (const p of list) {
    const st = statSync(p)
    if (st.isDirectory()) {
      if (isFlosDir(p)) { drafts.push(importFlos(p)); kinds.add('flos') }
      else if (isHumanlikeDataDir(p)) { drafts.push(importHumanlike(p)); kinds.add('humanlike') }
      else {
        const files = walkFiles(p)
        if (!files.length) throw new Error('目录里没有可导入的文件：' + p)
        for (const f of files) { drafts.push(looseDraft(f)); kinds.add('loose') }
      }
    } else if (/\.zip$/i.test(p)) {
      const pkg = loadPackage(readFileSync(p))
      const { ok, issues } = validatePackage(pkg)
      return {
        kind: 'taste', existing: true, pkg, ok, issues,
        report: { mapping: [], conflicts: [], warnings: [], segments: segmentsOf(pkg.manifest).length },
      }
    } else {
      drafts.push(looseDraft(p))
      kinds.add('loose')
    }
  }
  const merged = mergeDrafts(drafts)
  const conflicts = [...merged.conflicts, ...detectConflicts(merged.rules)]
  const req = {
    name: opts.name ?? '转换得到的 Taste 包',
    version: opts.version ?? '1.0.0',
    identity: merged.identity || '（待补）她是谁、怎么自称、和用户的关系。',
    rules: merged.rules,
    voice: merged.voice,
    state: merged.state || '场合：{{scene}}\n对方：{{nickname}}\n刚收到：{{last_message}}',
    references: merged.references,
    transparency: merged.transparency,
  }
  if (opts.mode === 'export') {
    req.name = opts.name ?? '导出的 Taste 包'
    req.transparency = { ...merged.transparency, stores: ['humanlike/ 数据目录（只读）', ...merged.transparency.stores.filter((s) => !s.startsWith('humanlike/'))] }
  }
  const { pkg, ok, issues } = generatePackage(req)
  return {
    kind: [...kinds].join('+') || 'loose',
    pkg, ok, issues,
    report: {
      mapping: merged.mapping,
      conflicts,
      warnings: merged.warnings,
      sources: list,
    },
  }
}
