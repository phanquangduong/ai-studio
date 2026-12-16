/** audio -> kiểm tra -> render. Render chỉ chạy khi đã duyệt (xem npm run review). */
import { execFileSync } from 'node:child_process'
import { projectId } from './lib'

const id = projectId()
const extra = process.argv.slice(2).filter((a) => a.startsWith('--'))
for (const script of ['build-audio', 'validate-project', 'render-video'])
  execFileSync(process.execPath, ['--import', 'tsx', `scripts/${script}.ts`, id, ...extra], { stdio: 'inherit' })
