/** Môi trường dùng lại được giữa các cảnh và dự án: chỉ là dữ liệu. */
import { LIBRARY } from '../engine/library'
import type { Environment, EnvLayer } from '../schema'

const layer = (asset: string, x: number, y: number, width: number, height: number, depth: number, more: Partial<EnvLayer> = {}): EnvLayer =>
  ({ asset: `assets/env/${asset}.svg`, x, y, width, height, depth, ...more })

const village: Environment = {
  leaves: 10,
  layers: [
    layer('sky', -240, -110, 2400, 1300, 0.05),
    layer('sun', 1500, 90, 260, 260, 0.1),
    layer('cloud', 150, 110, 420, 170, 0.15, { drift: 9 }),
    layer('cloud', 980, 40, 300, 122, 0.12, { drift: 6 }),
    layer('mountains', -340, 250, 2600, 620, 0.25),
    layer('hills', -340, 440, 2600, 520, 0.4),
    layer('village', -340, 380, 2600, 480, 0.55),
    layer('ground', -340, 735, 2600, 460, 1),
    layer('foreground-left', -130, 860, 620, 270, 1.35, { sway: 1.6 }),
    layer('foreground-right', 1430, 860, 620, 270, 1.35, { sway: 1.6 }),
  ],
}

export const ENVIRONMENTS: Record<string, Environment> = {
  village,
  paper: { layers: [layer('backdrop', -240, -110, 2400, 1300, 0.3)] },
  ...Object.fromEntries(Object.entries(LIBRARY.environments).map(([id, e]) => [id, { layers: e.layers }])),
}
