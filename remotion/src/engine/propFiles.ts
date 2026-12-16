/** File mà mỗi đạo cụ cần (không phụ thuộc React, script Node cũng dùng). */
import { LIBRARY } from './library'

export const PROP_FILES: Record<string, string[]> = {
  elephant: ['body', 'head', 'ear', 'trunk', 'tusk'].map((n) => `assets/props/elephant/${n}.svg`),
  tree: ['assets/props/tree.svg'],
  basket: ['assets/props/basket.svg'],
  ...Object.fromEntries(Object.entries(LIBRARY.props).map(([id, p]) => [id, [p.file]])),
}
