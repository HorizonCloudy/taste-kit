import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { buildPackage } from '../lib/taste/generate.js'
import { compose, describePackage } from '../lib/taste/compose.js'

const req = JSON.parse(readFileSync(new URL('../fixtures/req.json', import.meta.url), 'utf8'))
const pkg = buildPackage(req)

test('always 段总在，voice 按场景', () => {
  const priv = compose(pkg, { scene: 'private', state: {} })
  assert.ok(priv.included.includes('identity.md'))
  assert.ok(priv.included.includes('voice/private.md'))
  const grp = compose(pkg, { scene: 'group', state: {} })
  assert.ok(!grp.included.includes('voice/private.md'))
  assert.ok(grp.included.includes('rules/style.md'))
})

test('state 最后，占位符替换与缺失上报', () => {
  const { text, missing } = compose(pkg, { scene: 'private', state: { scene: '私聊', nickname: '阿满' } })
  assert.match(text, /对方：阿满/)
  assert.ok(text.trimEnd().endsWith('刚收到：'))
  assert.deepEqual(missing, ['last_message'])
})

test('概览统计常驻字数', () => {
  const info = describePackage(pkg)
  assert.ok(info.alwaysChars > 0 && info.alwaysChars <= 3500)
  assert.equal(info.segments.length, pkg.manifest.segments.length)
  assert.equal(info.segments.at(-1).file, 'state/template.md')
})
