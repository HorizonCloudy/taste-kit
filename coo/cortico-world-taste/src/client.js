/**
 * Taste World 的 web UI 客户端半边（WebUiClientBundle）。
 * 自包含：没有运行时 import，dist/panel.js 就是本文件的副本。
 * ctx: { root, scope: { instance }, invoke(method, args), signal }
 */
const STYLE = [
  '.taste-panel{--ink:#1b3533;--s:#586968;--bg:#fffef9;--line:#d9e4dc;--soft:#f2f6ef;--accent:#126554;--tint:#daf2e4;--coral:#ab452c;',
  'container:tastebox/inline-size;font:14px/1.65 system-ui,"Noto Sans CJK SC",sans-serif;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:20px;overflow:hidden;text-align:left}',
  '.taste-panel *{box-sizing:border-box;min-width:0}.taste-panel h3{margin:0;font-size:20px;font-weight:760}',
  '.taste-panel .tp-head{padding:20px 22px 0}.taste-panel .tp-caption{font-size:12px;color:var(--s)}',
  '.taste-panel .tp-body{padding:16px 22px 20px;display:grid;gap:10px}',
  '.taste-panel .tp-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center}',
  '.taste-panel .tp-label{font-size:12px;color:var(--s);min-width:3em}',
  '.taste-panel button,.taste-panel input{font:inherit;font-size:13px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:6px 12px}',
  '.taste-panel button{cursor:pointer}.taste-panel button:hover{background:var(--soft);border-color:var(--accent)}',
  '.taste-panel button[aria-pressed=true]{background:var(--tint);color:var(--accent);border-color:var(--accent)}',
  '.taste-panel .tp-del{padding:2px 8px;font-size:12px;color:var(--s)}',
  '.taste-panel .tp-preview{margin:0;padding:12px 14px;background:var(--soft);border:1px solid var(--line);border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;font-size:13px}',
  '.taste-panel .tp-count{font-size:12px;color:var(--s)}',
  '.taste-panel .tp-error{color:var(--coral);font-size:13px}',
  '@media(prefers-color-scheme: dark){.taste-panel{--ink:#e1f0eb;--s:#aac0b9;--bg:#172321;--line:#38514c;--soft:#1e302e;--accent:#95e1c3;--tint:#1d493f;--coral:#ffab92}}',
].join('')

function toBase64(bytes) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}

export default {
  panels: {
    taste: {
      async mount(ctx) {
        const doc = ctx.root.ownerDocument
        const signal = ctx.signal
        const invoke = (method, args = []) => ctx.invoke(method, args)
        const el = (tag, cls = '', text = '') => {
          const node = doc.createElement(tag)
          if (cls) node.className = cls
          if (text) node.textContent = text
          return node
        }
        const section = el('section', 'taste-panel')
        section.setAttribute('aria-label', 'Taste 人味配置包')
        const style = el('style')
        style.textContent = STYLE
        const head = el('div', 'tp-head')
        head.append(el('h3', '', 'Taste · 人味配置包'), el('div', 'tp-caption', '本地读取 · 不调用模型'))
        const body = el('div', 'tp-body')

        const pkgRow = el('div', 'tp-row')
        pkgRow.append(el('span', 'tp-label', '包'))
        const sceneRow = el('div', 'tp-row')
        sceneRow.append(el('span', 'tp-label', '场合'))
        const importRow = el('div', 'tp-row')
        importRow.append(el('span', 'tp-label', '导入'))
        const nameInput = el('input')
        nameInput.placeholder = '包名（可留空）'
        nameInput.setAttribute('aria-label', '导入包名')
        const fileInput = el('input')
        fileInput.type = 'file'
        fileInput.accept = '.zip,application/zip'
        fileInput.setAttribute('aria-label', '选择 TASTE.zip')
        importRow.append(nameInput, fileInput)
        const status = el('div', 'tp-count', '')
        const preview = el('pre', 'tp-preview', '选择上面的包查看拼装结果。')
        const count = el('div', 'tp-count', '')

        let current = ''
        let scene = 'private'

        const sceneButtons = new Map()
        for (const key of ['private', 'group', 'work']) {
          const b = el('button', '', key)
          b.type = 'button'
          sceneButtons.set(key, b)
          sceneRow.append(b)
          b.addEventListener('click', () => { scene = key; refresh() }, { signal })
        }

        async function reloadPackages() {
          const state = await invoke('state').catch(() => ({ packages: [], current: '', scene: 'private' }))
          if (signal?.aborted) return state
          if (!current || !state.packages.includes(current)) current = state.current || state.packages[0] || ''
          scene = state.scene || scene
          for (const node of [...pkgRow.querySelectorAll('button')]) node.remove()
          for (const name of state.packages) {
            const b = el('button', '', name)
            b.type = 'button'
            b.addEventListener('click', () => { current = name; refresh() }, { signal })
            const del = el('button', 'tp-del', '删除')
            del.type = 'button'
            del.title = '从包仓库删除 ' + name
            del.addEventListener('click', async () => {
              if (!confirm('删除包「' + name + '」？删除即撤销，不影响其它文件。')) return
              await invoke('delete', [name]).catch(() => {})
              await reloadPackages()
              await refresh()
            }, { signal })
            const wrap = el('span', 'tp-pair')
            wrap.append(b, del)
            wrap.dataset.name = name
            pkgRow.append(wrap)
          }
          if (!state.packages.length) pkgRow.append(el('span', 'tp-count', '还没有导入的包。'))
          for (const [key, b] of sceneButtons) b.setAttribute('aria-pressed', String(key === scene))
          return state
        }

        async function refresh() {
          for (const wrap of pkgRow.querySelectorAll('.tp-pair')) {
            wrap.querySelector('button').setAttribute('aria-pressed', String(wrap.dataset.name === current))
          }
          for (const [key, b] of sceneButtons) b.setAttribute('aria-pressed', String(key === scene))
          if (!current) {
            preview.textContent = '还没有选择包。'
            count.textContent = ''
            return
          }
          const out = await invoke('preview', [current, scene])
          if (signal?.aborted) return
          if (out.error) {
            preview.textContent = ''
            count.className = 'tp-error'
            count.textContent = out.error
            return
          }
          count.className = 'tp-count'
          preview.textContent = out.text || '（该场合没有可拼装的内容）'
          count.textContent = `共 ${out.chars} 字` + (out.missing?.length ? ` · 缺占位符：${out.missing.join(' / ')}` : '')
        }

        fileInput.addEventListener('change', async () => {
          const file = fileInput.files?.[0]
          if (!file) return
          status.className = 'tp-count'
          status.textContent = '正在导入 ' + file.name + '…'
          try {
            const bytes = new Uint8Array(await file.arrayBuffer())
            const requested = nameInput.value.trim() || file.name.replace(/\.zip$/i, '')
            const out = await invoke('import', [requested, toBase64(bytes)])
            if (out.ok) {
              status.className = 'tp-count'
              status.textContent = `已导入「${out.name}」。`
              current = out.name
              await reloadPackages()
              await refresh()
            } else {
              status.className = 'tp-error'
              status.textContent = '导入失败：' + (out.error ?? (out.issues ?? []).map((i) => `[${i.code}] ${i.message}`).join('；'))
            }
          } catch (error) {
            status.className = 'tp-error'
            status.textContent = '导入失败：' + String(error?.message ?? error)
          } finally {
            fileInput.value = ''
          }
        }, { signal })

        body.append(pkgRow, sceneRow, importRow, status, preview, count)
        section.append(style, head, body)
        ctx.root.replaceChildren(section)
        await reloadPackages()
        await refresh()

        signal?.addEventListener('abort', () => section.remove(), { once: true })
      },
    },
  },
}
