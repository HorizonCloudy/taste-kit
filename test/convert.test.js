import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { convert } from '../lib/taste/import/index.js'
import { detectConflicts } from '../lib/taste/import/flos.js'
import { textOf } from '../lib/taste/model.js'
import { generatePackage } from '../lib/taste/generate.js'
import { savePackage } from '../lib/taste/model.js'

const p = (rel) => fileURLToPath(new URL('../fixtures/' + rel, import.meta.url))
const req = JSON.parse(readFileSync(p('req.json'), 'utf8'))
const allText = (pkg) => [...pkg.files.values()].map((b) => b.toString('utf8')).join('\n')

test('flos 四件套：规则进 rules，协议与语料只进索引', () => {
  const r = convert([p('flos')])
  assert.equal(r.kind, 'flos')
  assert.ok(r.ok, JSON.stringify(r.issues))
  assert.ok(!allText(r.pkg).includes('吃了吗'), '语料原句不得进入包')
  assert.ok(!r.pkg.files.has('voice/private.md'), 'voice 必须原创，不得复制')
  assert.match(textOf(r.pkg, 'references/index.md'), /RUNTIME_PROTOCOLS/)
  assert.ok(r.report.mapping.length >= 3)
})

test('角色卡 JSON：人设进 identity，世界书进索引', () => {
  const r = convert([p('loose/card.json')])
  assert.ok(r.ok, JSON.stringify(r.issues))
  assert.match(textOf(r.pkg, 'identity.md'), /阿禾/)
  assert.match(textOf(r.pkg, 'references/index.md'), /世界书/)
})

test('旧人味包：只输出统计，不复制聊天原句', () => {
  const r = convert([p('humanlike')])
  assert.ok(r.ok, JSON.stringify(r.issues))
  assert.ok(!allText(r.pkg).includes('早呀，今天怎么起这么早'))
  assert.match(textOf(r.pkg, 'references/index.md'), /口风统计/)
  assert.match(textOf(r.pkg, 'rules/style.md'), /接住对方/)
})

test('已经是 Taste 包时原样返回', () => {
  const dir = mkdtempSync(join(tmpdir(), 'taste-'))
  const zip = join(dir, 'x.zip')
  const { pkg } = generatePackage(req)
  writeFileSync(zip, savePackage(pkg))
  const r = convert([zip])
  assert.equal(r.existing, true)
  assert.equal(r.ok, true)
})

test('冲突探测只报同一对象的正反两条', () => {
  const c = detectConflicts({
    'rules/style.md': ['不要用问句结尾。', '可以用问句结尾。', '不要用表情包。'],
  })
  assert.equal(c.length, 1)
  assert.match(c[0].a, /问句结尾/)
})
