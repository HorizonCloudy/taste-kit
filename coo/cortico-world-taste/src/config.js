/** Taste World 的配置段（worlds.taste.*）。 */

export const TASTE_DEFAULTS = {
  enabled: true,
  packageName: '',
  scene: 'private',
  stateJson: '{}',
}

export const TASTE_CONFIG_GROUP = {
  id: 'world:taste',
  label: 'Taste · 人味配置包',
  schema: {
    type: 'object',
    properties: {
      'worlds.taste.enabled': {
        type: 'boolean',
        title: '启用 Taste 包',
        description: '把已导入的 Taste 包拼装进提示词变量 {{taste.block}}。',
        default: true,
      },
      'worlds.taste.packageName': {
        type: 'string',
        title: '当前使用的包',
        description: 'dataDir/taste/packages 下的 zip 文件名（不含 .zip），留空则不加载。',
        default: '',
      },
      'worlds.taste.scene': {
        type: 'string',
        title: '当前场合',
        enum: ['private', 'group', 'work'],
        description: '决定加载哪些 voice 段。',
        default: 'private',
      },
      'worlds.taste.stateJson': {
        type: 'string',
        title: '状态占位符（JSON）',
        description: '填 state/template.md 里的 {{占位符}}，例如 {"nickname":"小满","scene":"私聊"}。',
        default: '{}',
      },
    },
  },
}

export function normalizeConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {}
  const scene = ['private', 'group', 'work'].includes(src.scene) ? src.scene : TASTE_DEFAULTS.scene
  let state = {}
  try {
    const parsed = JSON.parse(typeof src.stateJson === 'string' ? src.stateJson : '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) state = parsed
  } catch { /* 非法 JSON 按空状态 */ }
  return {
    enabled: src.enabled !== false,
    packageName: typeof src.packageName === 'string' ? src.packageName.trim() : '',
    scene,
    state,
  }
}
