/** File mà mỗi đạo cụ cần (không phụ thuộc React, script Node cũng dùng). */
import { LIBRARY } from './library'

export const PROP_FILES: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(LIBRARY.props).map(([id, p]) => [id, [p.file]])),
}
