import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TASTE } from '../coo/cortico-world-taste/src/index.js'
import { TasteWorld } from '../coo/cortico-world-taste/src/world.js'
import { generatePackage } from '../lib/taste/generate.js'
import { savePackage } from '../lib/taste/model.js'
import { readFileSync } from 'node:fs'

const req = JSON.parse(readFileSync(new URL('../fixtures/req.json', import.meta.url), 'utf8'))
const flosDir = fileURLToPath(new URL('../fixtures/flos', import.meta.url))

function home() {
  const dir = mkdtempSync(join(tmpdir(), 'coo-'))
  mkdirSync(join(dir, 'taste', 'packages'), { recursive: true })
  writeFileSync(join(dir, 'taste', 'packages', 'demo.zip'), savePackage(generatePackage(req).pkg))
  return dir
}

test('WorldDefinition 形状', () => {
  assert.equal(TASTE.id, 'taste')
  assert.equal(typeof TASTE.create, 'function')
  assert.equal(TASTE.describe.tools.length, 5)
  assert.deepEqual(TASTE.describe.events, [])
})

test('create() 返回的实例 id 与定义 id 一致', () => {
  const world = TASTE.create({ cfg: {}, dataDir: home() })
  assert.equal(world.id, TASTE.id)
  assert.equal(typeof world.envPromptVars, 'function')
  assert.equal(typeof world.tools, 'function')
})

test('envPromptVars 拼装当前包', () => {
  const world = new TasteWorld(
    { enabled: true, packageName: 'demo', scene: 'private', stateJson: '{"nickname":"阿满","scene":"私聊"}' },
    home(),
  )
  const vars = world.envPromptVars()
  assert.match(vars['taste.block'], /对方：阿满/)
  assert.equal(Number(vars['taste.chars']), [...vars['taste.block']].length)
})

test('未选包时不注入', () => {
  const world = new TasteWorld({ enabled: true, packageName: '' }, home())
  assert.equal(world.envPromptVars(), null)
})

test('webUi 声明面板与配置组', () => {
  const world = TASTE.create({ cfg: {}, dataDir: home() })
  const ui = world.webUi()
  assert.equal(ui.panels.length, 1)
  assert.equal(ui.panels[0].id, 'taste')
  assert.equal(ui.config[0].id, 'world:taste')
})

test('面板 invoke 接口与客户端产物', async () => {
  const dir = home()
  const world = TASTE.create({ cfg: { packageName: 'demo' }, dataDir: dir })
  const ui = world.webUi()
  const state = await ui.invoke('taste', 'state', [])
  assert.ok(state.packages.includes('demo'))
  const preview = await ui.invoke('taste', 'preview', ['demo', 'group'])
  assert.ok(preview.chars > 0)
  const client = readFileSync(new URL('../coo/cortico-world-taste/dist/panel.js', import.meta.url), 'utf8')
  assert.match(client, /panels/)
  assert.match(client, /mount/)
  const pkg = JSON.parse(readFileSync(new URL('../coo/cortico-world-taste/package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.cortico.webUiClient, 'dist/panel.js')
})

test('面板导入：base64 → 包仓库，删除即撤销', async () => {
  const dir = home()
  const world = TASTE.create({ cfg: {}, dataDir: dir })
  const ui = world.webUi()
  const bytes = savePackage(generatePackage(req).pkg)
  const out = await ui.invoke('taste', 'import', ['ui-demo', bytes.toString('base64')])
  assert.equal(out.ok, true, JSON.stringify(out))
  assert.ok(world.listPackages().includes('ui-demo'))
  const del = await ui.invoke('taste', 'delete', ['ui-demo'])
  assert.equal(del.ok, true)
  assert.ok(!world.listPackages().includes('ui-demo'))
})

test('工具：校验、导入、拼装', async () => {
  const dir = home()
  const world = new TasteWorld({ enabled: true, packageName: 'demo' }, dir)
  const v = await world.run('taste_validate', { path: join(dir, 'taste', 'packages', 'demo.zip') })
  assert.equal(v.ok, true)

  const imported = await world.run('taste_import', { path: flosDir, name: 'flos-demo' })
  assert.equal(imported.ok, true)
  assert.ok(world.listPackages().includes('flos-demo'))

  const composed = await world.run('taste_compose', { packageName: 'flos-demo', scene: 'group', state: {} })
  assert.ok(composed.text.length > 0)
})
