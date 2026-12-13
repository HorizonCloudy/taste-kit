/** 从 TOOL_DECLS 生成 describe.json（不依赖 Cortico 运行时）。 */
import { writeFileSync } from 'node:fs'
import { TOOL_DECLS } from '../src/world.js'

const describe = {
  tools: TOOL_DECLS.map(({ name, description, parameters }) => ({ name, description, parameters })),
  events: [],
  prompts: [],
}
writeFileSync(new URL('../describe.json', import.meta.url), JSON.stringify(describe, null, 2) + '\n')
console.log(`describe.json 已写入：${describe.tools.length} tools`)
