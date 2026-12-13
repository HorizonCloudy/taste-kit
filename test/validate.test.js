import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { buildPackage } from '../lib/taste/generate.js'
import { validatePackage } from '../lib/taste/validate.js'

const req = JSON.parse(readFileSync(new URL('../fixtures/req.json', import.meta.url), 'utf8'))
const good = () => buildPackage(req)
const codes = (pkg) => validatePackage(pkg).issues.map((i) => i.code)
const seg = (pkg, file) => pkg.manifest.segments.find((s) => s.file === file)

test('合法包通过', () => {
  const { ok, issues } = validatePackage(good())
  assert.equal(ok, true, JSON.stringify(issues))
})

test('T-002 format', () => {
  const pkg = good()
  pkg.manifest.format = 'taste-v2'
  assert.ok(codes(pkg).includes('T-002'))
})

test('T-003 版本号', () => {
  const pkg = good()
  pkg.manifest.version = 'v1'
  assert.ok(codes(pkg).includes('T-003'))
})

test('T-004 缺少文件 / T-005 重复声明', () => {
  const pkg = good()
  pkg.manifest.segments.push({ file: 'nope.md', always: true, maxBytes: 10 })
  assert.ok(codes(pkg).includes('T-004'))

  const dup = good()
  dup.manifest.segments.push({ file: 'identity.md', always: true, maxBytes: 600 })
  assert.ok(codes(dup).includes('T-005'))
})

test('T-007 未知场景', () => {
  const pkg = good()
  pkg.manifest.segments[0].scene = 'team'
  delete pkg.manifest.segments[0].always
  assert.ok(codes(pkg).includes('T-007'))
})

test('T-010 always 超 3500 字', () => {
  const pkg = good()
  const s = seg(pkg, 'identity.md')
  s.maxBytes = 100000
  pkg.files.set('identity.md', Buffer.from('长'.repeat(3600)))
  const all = codes(pkg)
  assert.ok(all.includes('T-010'))
  assert.ok(all.includes('T-011'))
})

test('T-011 identity 超过 200 字', () => {
  const pkg = good()
  pkg.files.set('identity.md', Buffer.from('a'.repeat(201)))
  assert.ok(codes(pkg).includes('T-011'))
})

test('T-012 rules 超过 1024 字节', () => {
  const pkg = good()
  pkg.files.set('rules/style.md', Buffer.from('- ' + 'a'.repeat(1100)))
  assert.ok(codes(pkg).includes('T-012'))
})

test('T-013 voice 句数不足是 warning', () => {
  const pkg = good()
  pkg.files.set('voice/private.md', Buffer.from('只有一句。\n还有第二句。'))
  const issue = validatePackage(pkg).issues.find((i) => i.code === 'T-013')
  assert.equal(issue.level, 'warning')
})

test('T-014 state 缺占位符 / 超长', () => {
  const pkg = good()
  pkg.files.set('state/template.md', Buffer.from('没有占位符'))
  assert.ok(codes(pkg).includes('T-014'))
})

test('T-015 transparency 缺字段', () => {
  const pkg = good()
  delete pkg.manifest.transparency
  assert.ok(codes(pkg).includes('T-015'))
})

test('T-016 纯形容词规则是 warning', () => {
  const pkg = good()
  pkg.files.set('rules/style.md', Buffer.from('# 语气\n- 自然一点\n'))
  const issue = validatePackage(pkg).issues.find((i) => i.code === 'T-016')
  assert.equal(issue.level, 'warning')
})

test('T-017 本机绝对路径 / T-018 凭据', () => {
  const pkg = good()
  pkg.files.set('identity.md', Buffer.from('看 C:\\Users\\me\\secret.txt'))
  assert.ok(codes(pkg).includes('T-017'))

  const sec = good()
  sec.files.set('identity.md', Buffer.from('token = sk-' + 'a'.repeat(24)))
  assert.ok(codes(sec).includes('T-018'))
})

test('T-020 state 必须是最后一个 always 段', () => {
  const pkg = good()
  const state = pkg.manifest.segments.pop()
  pkg.manifest.segments.unshift(state)
  assert.ok(codes(pkg).includes('T-020'))
})

test('T-022 缺 README 是 warning', () => {
  const pkg = good()
  pkg.files.delete('README.md')
  const issue = validatePackage(pkg).issues.find((i) => i.code === 'T-022')
  assert.equal(issue.level, 'warning')
})
