window.__ModuleLoader__.load({
  id: 'dsh-taste',
  factory: (require) => {
    const jsx = require('react/jsx-runtime')

    function SettingsPanel() {
      return jsx.jsx('section', { style: { display: 'grid', gap: 6 }, children: [
        jsx.jsx('strong', { key: 'title', children: 'Taste 包' }),
        jsx.jsx('span', { key: 'hint', style: { opacity: 0.7 }, children: 'taste-v1：在对话里用 taste_validate / taste_inspect / taste_convert / taste_generate / taste_export；命令行见 bin/taste.js。' }),
      ] })
    }

    function injectSlot(ctx, name, definition, component) {
      let disposeRegistration = null
      const release = () => {
        const dispose = disposeRegistration
        disposeRegistration = null
        dispose?.()
      }
      return ctx.slots.inject(name, () => {
        // 客户端重载时 provider 会再次调用：先释放上一次注册。
        release()
        const registration = ctx.slots.register({ name, ...definition }, component)
        disposeRegistration = typeof registration === 'function' ? registration : null
        return release
      })
    }

    function apply(ctx) {
      return injectSlot(ctx, 'settings.section', { id: 'dsh-taste-settings', order: 40, label: () => 'Taste 包' }, SettingsPanel)
    }

    return { apply, inject: ['slots'] }
  },
})
