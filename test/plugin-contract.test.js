import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, TOOLS } from '../lib/index.js'
import { generatePackage } from '../lib/taste/generate.js'
import { savePackage } from '../lib/taste/model.js'

const req = JSON.parse(readFileSync(new URL('../fixtures/req.json', import.meta.url), 'utf8'))

function fakeCtx() {
  const tools = []
  const routes = []
  return {
    tools: { register: (t) => { tools.push(t); return () => {} } },
    webServer: { register: (r) => { routes.push(r); return () => {} } },
    effect: (fn) => { fn() },
    _tools: tools,
    _routes: routes,
  }
}

test('插件注册 5 个工具和 /taste 路由', () => {
  const ctx = fakeCtx()
  apply(ctx)
  assert.equal(ctx._tools.length, 5)
  assert.deepEqual(ctx._tools.map((t) => t.name), TOOLS.map((t) => t.name))
  assert.equal(ctx._routes[0].path, '/taste')
  assert.equal(ctx._routes[0].kind, 'exact')
})

test('taste_validate 工具可执行', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'taste-'))
  const zip = join(dir, 't.zip')
  writeFileSync(zip, savePackage(generatePackage(req).pkg))
  const tool = TOOLS.find((t) => t.name === 'taste_validate')
  const out = await tool.execute({ path: zip })
  assert.equal(out.ok, true, JSON.stringify(out.issues))
})

test('客户端半边与 manifest 一致', () => {
  const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(client, /__ModuleLoader__\.load/)
  assert.match(client, /settings\.section/)
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots'))
  assert.equal(pkg.exports['./client'], './lib/client.js')
})
