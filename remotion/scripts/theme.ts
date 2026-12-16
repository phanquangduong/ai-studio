/**
 * Lưu màu / phong cách riêng của dự án rồi chụp lại ảnh tạo hình bị ảnh hưởng.
 * npm run theme -- <dự án>   (tuỳ chỉnh dạng JSON trong biến môi trường THEME)
 */
import { execFileSync } from 'node:child_process'
import { die, jsonMode, progress, projectId } from './lib'
import { saveTheme, themeSchema } from './theme-lib'

const id = projectId()
const parsed = themeSchema.safeParse(JSON.parse(process.env.THEME || 'null'))
if (!parsed.success) die('Tuỳ chỉnh màu / phong cách không hợp lệ')

progress(0.01, 'Đang lưu màu và phong cách...')
saveTheme(id, parsed.data!)
execFileSync(
  process.execPath,
  ['--import', 'tsx', 'scripts/review.ts', id, '--stage=assets', '--outdated', ...(jsonMode ? ['--json'] : [])],
  { stdio: ['ignore', 'inherit', 'inherit'] },
)
progress(1, 'Đã áp dụng')
