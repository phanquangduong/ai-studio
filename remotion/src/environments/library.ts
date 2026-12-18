/** Môi trường dùng lại được giữa các cảnh và dự án: chỉ là dữ liệu. */
import { LIBRARY } from '../engine/library'
import type { Environment, EnvLayer } from '../schema'

const layer = (asset: string, x: number, y: number, width: number, height: number, depth: number, more: Partial<EnvLayer> = {}): EnvLayer =>
  ({ asset: `assets/env/${asset}.svg`, x, y, width, height, depth, ...more })

export const ENVIRONMENTS: Record<string, Environment> = {
  paper: { layers: [layer('backdrop', -240, -110, 2400, 1300, 0.3)] },
  ...Object.fromEntries(Object.entries(LIBRARY.environments).map(([id, e]) => [id, { layers: e.layers }])),
}
