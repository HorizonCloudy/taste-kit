import assert from 'node:assert/strict'
import test from 'node:test'
import { readZip, writeZip } from '../lib/taste/zip.js'

test('zip 往返保留内容与路径', () => {
  const bytes = writeZip([
    { path: 'manifest.json', data: '{"format":"taste-v1"}' },
    { path: 'rules/style.md', data: '# 语气\n- 先接住对方最在意的事' },
  ])
  const files = readZip(bytes)
  assert.equal(files.size, 2)
  assert.equal(files.get('manifest.json').toString('utf8'), '{"format":"taste-v1"}')
  assert.match(files.get('rules/style.md').toString('utf8'), /先接住/)
})

test('zip 拒绝重复路径与越界路径', () => {
  assert.throws(() => writeZip([{ path: 'a', data: '1' }, { path: 'a', data: '2' }]), /重复路径/)
  assert.throws(() => writeZip([{ path: '../a', data: '1' }]), /非法路径/)
})

test('zip 输出是确定性的', () => {
  const a = writeZip([{ path: 'a.txt', data: 'x' }])
  const b = writeZip([{ path: 'a.txt', data: 'x' }])
  assert.deepEqual(a, b)
})
