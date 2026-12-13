#!/usr/bin/env node
/** Taste CLI：生成、校验、概览、导入、导出、拼装。 */
import { readFileSync, writeFileSync } from 'node:fs'
import { generatePackage } from '../lib/taste/generate.js'
import { loadPackage, savePackage } from '../lib/taste/model.js'
import { summarize, validatePackage } from '../lib/taste/validate.js'
import { compose, describePackage } from '../lib/taste/compose.js'
import { convert } from '../lib/taste/import/index.js'

const USAGE = `Taste 包工具（taste-v1）

  taste generate <需求.json|-> [-o TASTE.zip]   从需求生成新包
  taste validate <TASTE.zip> [--json]            按规范校验
  taste inspect  <TASTE.zip> [--json]            逐段概览
  taste import   <路径...> [-o TASTE.zip] [--report r.json] [--name 名称]
                                                flos 四件套 / 旧人味包 / 散装文件 → Taste
  taste export   <人味数据目录> [-o TASTE.zip]   当前配置 → Taste
  taste compose  <TASTE.zip> [--scene group] [--state state.json]
                                                拼装出本轮提示词
`

function parse(argv) {
  const pos = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const key = a.slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) flags[key] = true
      else { flags[key] = next; i++ }
    } else if (a === '-o' && argv[i + 1]) {
      flags.o = argv[++i]
    } else pos.push(a)
  }
  return { pos, flags }
}

const readInput = (p) => (p === '-' ? readFileSync(0, 'utf8') : readFileSync(p, 'utf8'))
const out = (flags) => flags.o ?? flags.output ?? 'TASTE.zip'
function fail(message, issues = []) {
  console.error('✗ ' + message)
  for (const i of issues) console.error(`  [${i.code}] ${i.level}: ${i.message}`)
  process.exit(1)
}

const [command, ...rest] = process.argv.slice(2)
const { pos, flags } = parse(rest)

try {
  if (command === 'generate') {
    if (!pos[0]) fail('缺少需求文件')
    const req = JSON.parse(readInput(pos[0]))
    const { pkg, ok, issues } = generatePackage(req)
    if (!ok) fail('生成结果不符合规范', issues)
    writeFileSync(out(flags), savePackage(pkg))
    console.log(`✓ 已写出 ${out(flags)}（${summarize(issues)}）`)
  } else if (command === 'validate') {
    if (!pos[0]) fail('缺少 TASTE.zip')
    const pkg = loadPackage(readFileSync(pos[0]))
    const { ok, issues } = validatePackage(pkg)
    if (flags.json) console.log(JSON.stringify({ ok, issues }, null, 2))
    else {
      console.log(ok ? `✓ 一致（${summarize(issues)}）` : `✗ 不一致（${summarize(issues)}）`)
      for (const i of issues) console.log(`  [${i.code}] ${i.level}: ${i.message}`)
    }
    if (!ok) process.exit(1)
  } else if (command === 'inspect') {
    if (!pos[0]) fail('缺少 TASTE.zip')
    const info = describePackage(loadPackage(readFileSync(pos[0])))
    if (flags.json) console.log(JSON.stringify(info, null, 2))
    else {
      console.log(`${info.name} v${info.version}（${info.format}）`)
      console.log(`常驻合计 ${info.alwaysChars} / ${info.alwaysBudget} 字`)
      for (const s of info.segments) console.log(`  ${s.file.padEnd(24)} ${s.mode.padEnd(12)} ${s.chars} 字 / ${s.bytes} B（上限 ${s.maxBytes}）`)
      console.log(`透明：额外模型调用=${info.transparency?.extraModelCalls} 联网=${info.transparency?.network} 存储=${JSON.stringify(info.transparency?.stores)}`)
      console.log(`删除：${info.transparency?.delete}`)
    }
  } else if (command === 'import' || command === 'export') {
    if (!pos.length) fail('缺少来源路径')
    const result = convert(pos, { name: flags.name, mode: command === 'export' ? 'export' : 'import' })
    if (result.existing) {
      writeFileSync(out(flags), savePackage(result.pkg))
      console.log(`✓ 已经是一个 Taste 包，复制到 ${out(flags)}（${summarize(result.issues)}）`)
    } else {
      writeFileSync(out(flags), savePackage(result.pkg))
      const report = { kind: result.kind, ok: result.ok, issues: result.issues, ...result.report }
      const rp = flags.report ?? out(flags).replace(/\.zip$/i, '') + '.report.json'
      writeFileSync(rp, JSON.stringify(report, null, 2) + '\n')
      console.log(`✓ 已转换 ${pos.join(', ')} → ${out(flags)}（${summarize(result.issues)}）`)
      console.log(`  映射 ${report.mapping.length} 条 · 冲突 ${report.conflicts.length} 条 · 提示 ${report.warnings.length} 条`)
      console.log(`  报告：${rp}`)
      if (!result.ok) {
        for (const i of result.issues.filter((x) => x.level === 'error')) console.error(`  [${i.code}] ${i.message}`)
        process.exit(1)
      }
    }
  } else if (command === 'compose') {
    if (!pos[0]) fail('缺少 TASTE.zip')
    const pkg = loadPackage(readFileSync(pos[0]))
    const state = flags.state ? JSON.parse(readFileSync(flags.state, 'utf8')) : {}
    const { text, included, missing, chars } = compose(pkg, { scene: flags.scene ?? 'private', state })
    console.log(text)
    console.error(`\n（${chars} 字 · ${included.length} 段${missing.length ? ' · 缺占位符：' + missing.join('/') : ''}）`)
  } else {
    console.log(USAGE)
    if (command) process.exit(1)
  }
} catch (error) {
  fail(error?.message ?? String(error))
}
