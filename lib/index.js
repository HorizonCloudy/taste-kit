/**
 * dsh-taste 宿主半边：把 Taste 核心注册成智能体工具，并暴露只读状态路由。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { describePackage } from './taste/compose.js'
import { generatePackage } from './taste/generate.js'
import { convert } from './taste/import/index.js'
import { loadPackage, savePackage } from './taste/model.js'
import { summarize, validatePackage } from './taste/validate.js'

export const name = 'dsh-taste'

/** 工具与 HTTP 路由两个注册表都要就绪。 */
export const inject = ['tools', 'webServer']

const str = (description) => ({ type: 'string', description })

export const TOOLS = [
  {
    name: 'taste_validate',
    description: '校验一个 TASTE.zip 是否符合 taste-v1 规范（结构、预算、透明字段、安全规则）。只读。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: { path: str('TASTE.zip 的路径') },
    },
    async execute({ path }) {
      const { ok, issues } = validatePackage(loadPackage(readFileSync(path)))
      return { ok, summary: summarize(issues), issues }
    },
  },
  {
    name: 'taste_inspect',
    description: '概览一个 TASTE.zip：逐段字数、常驻还是按场景、maxBytes、透明字段与删除方式。只读。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: { path: str('TASTE.zip 的路径') },
    },
    async execute({ path }) {
      return describePackage(loadPackage(readFileSync(path)))
    },
  },
  {
    name: 'taste_convert',
    description: '把 flos 四件套、旧人味包目录或散装提示词/语料/角色卡转换成 Taste 包，返回映射与冲突报告。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['paths'],
      properties: {
        paths: { type: 'array', items: { type: 'string' }, description: '来源文件或目录' },
        output: str('输出 TASTE.zip 路径；省略则不写盘'),
        name: str('包名'),
      },
    },
    async execute({ paths, output, name }) {
      const result = convert(paths, { name })
      if (output) writeFileSync(output, savePackage(result.pkg))
      return {
        kind: result.kind, ok: result.ok, issues: result.issues,
        mapping: result.report.mapping, conflicts: result.report.conflicts, warnings: result.report.warnings,
        ...(output ? { output } : {}),
      }
    },
  },
  {
    name: 'taste_generate',
    description: '从结构化需求（identity、rules、voice、state、references）生成一个新的 Taste 包。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['requirement'],
      properties: {
        requirement: { type: 'object', description: '需求对象，字段见 SPEC.md 第 4、5 节' },
        output: str('输出 TASTE.zip 路径；省略则不写盘'),
      },
    },
    async execute({ requirement, output }) {
      const { pkg, ok, issues } = generatePackage(requirement)
      if (output && ok) writeFileSync(output, savePackage(pkg))
      return { ok, issues, ...(output ? { output } : {}) }
    },
  },
  {
    name: 'taste_export',
    description: '把人味运行配置导出成 Taste 包：规则来自自定义提示词，口风只输出统计，不复制聊天原文。',
    parameters: {
      type: 'object', additionalProperties: false, required: ['dir'],
      properties: { dir: str('人味数据目录（含 custom.json / voice.json）'), output: str('输出 TASTE.zip 路径；省略则不写盘') },
    },
    async execute({ dir, output }) {
      const result = convert([dir], { mode: 'export' })
      if (output) writeFileSync(output, savePackage(result.pkg))
      return { ok: result.ok, issues: result.issues, mapping: result.report.mapping, ...(output ? { output } : {}) }
    },
  },
]

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

export function apply(ctx) {
  ctx.effect(() => {
    const disposers = TOOLS.map((tool) => ctx.tools.register(tool))
    return () => {
      for (const dispose of disposers) if (typeof dispose === 'function') dispose()
    }
  }, 'dsh-taste tools')

  ctx.effect(() => {
    const dispose = ctx.webServer.register({
      kind: 'exact',
      path: '/taste',
      handler: async (req, res) => {
        if (req.method !== 'GET') return json(res, 405, { ok: false, error: 'method not allowed' })
        json(res, 200, { ok: true, plugin: name, spec: 'taste-v1', tools: TOOLS.map((t) => t.name) })
      },
    })
    return () => {
      if (typeof dispose === 'function') dispose()
    }
  }, 'dsh-taste route')
}
