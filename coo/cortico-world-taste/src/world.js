/** Taste World：管理 TASTE.zip，并把拼装结果暴露成提示词变量。 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { normalizeConfig, TASTE_CONFIG_GROUP } from './config.js'
import {
  compose, convert, describePackage, generatePackage, loadPackage, savePackage, summarize, validatePackage,
} from '../../../lib/taste/index.js'

const pathField = (description) => ({ type: 'string', description })

/** 工具声明；describe.json 由 scripts/describe.js 从这里生成。 */
export const TOOL_DECLS = [
  {
    name: 'taste_validate',
    description: '校验一个 TASTE.zip 是否符合 taste-v1 规范。只读。',
    parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: pathField('TASTE.zip 的路径') } },
  },
  {
    name: 'taste_inspect',
    description: '概览一个 TASTE.zip：逐段字数、常驻或按场景、透明字段与删除方式。只读。',
    parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: pathField('TASTE.zip 的路径') } },
  },
  {
    name: 'taste_import',
    description: '把一个 TASTE.zip 或可转换的来源（flos 四件套 / 旧人味包 / 散装语料）导入到本 World 的包仓库。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: { path: pathField('TASTE.zip 或来源路径'), name: pathField('可选的包名（不含 .zip）') },
    },
  },
  {
    name: 'taste_export',
    description: '把当前人味配置导出成 Taste 包；口风只输出统计，不复制聊天原文。',
    parameters: { type: 'object', additionalProperties: false, properties: { name: pathField('可选的包名') } },
  },
  {
    name: 'taste_compose',
    description: '按场合拼装指定（或当前）Taste 包，返回本轮提示词文本。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        packageName: pathField('包名，省略用配置里的当前包'),
        scene: { type: 'string', enum: ['private', 'group', 'work'], description: '场合' },
        state: { type: 'object', description: 'state 模板的占位符值' },
      },
    },
  },
]

const safeName = (s) => String(s ?? '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)

export class TasteWorld {
  /** World 实例 id 必须与定义 id 一致，否则宿主拒绝加载。 */
  id = 'taste'

  constructor(cfg, dataDir) {
    this.cfg = normalizeConfig(cfg)
    this.root = join(dataDir, 'taste')
    this.packagesDir = join(this.root, 'packages')
  }

  envPromptVars() {
    if (!this.cfg.enabled || !this.cfg.packageName) return null
    const path = join(this.packagesDir, this.cfg.packageName + '.zip')
    if (!existsSync(path)) return { 'taste.block': '', 'taste.error': '找不到包：' + this.cfg.packageName }
    try {
      const pkg = loadPackage(readFileSync(path))
      const { text, chars, missing } = compose(pkg, { scene: this.cfg.scene, state: this.cfg.state })
      return {
        'taste.block': text,
        'taste.package': String(pkg.manifest.name ?? this.cfg.packageName),
        'taste.chars': String(chars),
        ...(missing.length ? { 'taste.missing': missing.join('/') } : {}),
      }
    } catch (error) {
      return { 'taste.block': '', 'taste.error': String(error?.message ?? error) }
    }
  }

  tools() {
    return TOOL_DECLS.map((decl) => ({ ...decl, handler: (args) => this.run(decl.name, args) }))
  }

  async run(name, args = {}) {
    switch (name) {
      case 'taste_validate': {
        const { ok, issues } = validatePackage(loadPackage(readFileSync(args.path)))
        return { ok, summary: summarize(issues), issues }
      }
      case 'taste_inspect':
        return describePackage(loadPackage(readFileSync(args.path)))
      case 'taste_import': {
        mkdirSync(this.packagesDir, { recursive: true })
        let pkg
        let report = null
        if (/\.zip$/i.test(args.path)) {
          pkg = loadPackage(readFileSync(args.path))
        } else {
          const result = convert([args.path])
          pkg = result.pkg
          report = { kind: result.kind, mapping: result.report.mapping, conflicts: result.report.conflicts, warnings: result.report.warnings, issues: result.issues }
        }
        const name = safeName(args.name ?? pkg.manifest.name ?? basename(args.path).replace(/\.zip$/i, '')) || 'taste'
        const out = join(this.packagesDir, name + '.zip')
        writeFileSync(out, savePackage(pkg))
        return { ok: true, name, path: out, ...(report ? { report } : {}) }
      }
      case 'taste_export': {
        const humanlikeDir = join(this.root, '..', 'humanlike')
        if (!existsSync(humanlikeDir)) throw new Error('找不到人味数据目录：' + humanlikeDir)
        const result = convert([humanlikeDir], { mode: 'export' })
        mkdirSync(this.packagesDir, { recursive: true })
        const name = safeName(args.name ?? result.pkg.manifest.name) || 'exported'
        const out = join(this.packagesDir, name + '.zip')
        writeFileSync(out, savePackage(result.pkg))
        return { ok: result.ok, name, path: out, issues: result.issues, mapping: result.report.mapping }
      }
      case 'taste_compose': {
        const packageName = args.packageName ?? this.cfg.packageName
        if (!packageName) throw new Error('还没有指定包')
        const pkg = loadPackage(readFileSync(join(this.packagesDir, packageName + '.zip')))
        return compose(pkg, { scene: args.scene ?? this.cfg.scene, state: args.state ?? this.cfg.state })
      }
      default:
        throw new Error('未知的 Taste 操作：' + name)
    }
  }

  listPackages() {
    if (!existsSync(this.packagesDir)) return []
    return readdirSync(this.packagesDir).filter((f) => f.endsWith('.zip')).map((f) => f.slice(0, -4))
  }

  start(host) { this.host = host }
  stop() { this.host = undefined }

  webUi() {
    return {
      label: 'Taste · 人味配置包',
      badges: [
        { label: '当前包', value: this.cfg.packageName || '未选择' },
        { label: '场合', value: this.cfg.scene },
        { label: '已导入', value: this.listPackages().length },
      ],
      config: [TASTE_CONFIG_GROUP],
      panels: [
        {
          id: 'taste',
          title: 'Taste 包',
          description: '查看已导入的包，并按场合预览拼装结果。当前包、场合和状态占位符在「配置」里调整。',
        },
      ],
      invoke: async (panel, method, args = []) => {
        if (panel !== 'taste') throw new Error('未知的 Taste 面板：' + panel)
        if (method === 'state') {
          return {
            packages: this.listPackages(),
            current: this.cfg.packageName,
            scene: this.cfg.scene,
            enabled: this.cfg.enabled,
          }
        }
        if (method === 'preview') {
          const [requested, requestedScene] = args
          const name = typeof requested === 'string' && requested ? requested : this.cfg.packageName
          if (!name) return { text: '', chars: 0, missing: [], error: '还没有选择包' }
          try {
            const pkg = loadPackage(readFileSync(join(this.packagesDir, name + '.zip')))
            const { text, chars, missing } = compose(pkg, { scene: requestedScene ?? this.cfg.scene, state: this.cfg.state })
            return { text: text.slice(0, 2000), chars, missing }
          } catch (error) {
            return { text: '', chars: 0, missing: [], error: String(error?.message ?? error) }
          }
        }
        if (method === 'import') {
          const [requestedName, base64] = args
          if (typeof base64 !== 'string' || !base64) return { ok: false, error: '没有收到文件内容' }
          const bytes = Buffer.from(base64, 'base64')
          if (!bytes.length) return { ok: false, error: '文件是空的' }
          if (bytes.length > 8 * 1024 * 1024) return { ok: false, error: '文件超过 8 MB' }
          let pkg
          try {
            pkg = loadPackage(bytes)
          } catch (error) {
            return { ok: false, error: '不是有效的 Taste 包：' + String(error?.message ?? error) }
          }
          const { ok, issues } = validatePackage(pkg)
          if (!ok) return { ok: false, issues }
          mkdirSync(this.packagesDir, { recursive: true })
          const name = safeName(requestedName ?? pkg.manifest.name) || 'imported'
          writeFileSync(join(this.packagesDir, name + '.zip'), savePackage(pkg))
          return { ok: true, name }
        }
        if (method === 'delete') {
          const [name] = args
          const target = join(this.packagesDir, safeName(name) + '.zip')
          if (!existsSync(target)) return { ok: false, error: '找不到包：' + name }
          rmSync(target)
          return { ok: true, name: safeName(name) }
        }
        throw new Error('未知的 Taste 面板操作：' + method)
      },
    }
  }
}
