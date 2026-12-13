/** B · 把当前生效的配置反向打包成 Taste 包（与导入共用一条管线）。 */
import { convert } from './import/index.js'

export function exportPackage(dir, opts = {}) {
  return convert([dir], { ...opts, mode: 'export' })
}
