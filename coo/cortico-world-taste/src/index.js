/** Cortico World 入口：默认导出 WorldDefinition。 */
import { TASTE_DEFAULTS } from './config.js'
import { TOOL_DECLS, TasteWorld } from './world.js'

export const TASTE = {
  id: 'taste',
  label: 'Taste · 人味配置包',
  defaults: () => ({ ...TASTE_DEFAULTS }),
  create: (ctx) => new TasteWorld(ctx.cfg, ctx.dataDir),
  describe: {
    tools: TOOL_DECLS.map(({ name, description, parameters }) => ({ name, description, parameters })),
    events: [],
  },
}

export default TASTE
export { TasteWorld } from './world.js'
export { TASTE_DEFAULTS, TASTE_CONFIG_GROUP } from './config.js'
