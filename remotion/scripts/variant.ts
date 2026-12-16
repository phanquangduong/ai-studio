/** npm run variant -- <dự án> --item=character-thay-mot.jpeg [--reset]  → đổi mẫu hình rồi chụp lại */
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { backupDesign } from './design-spec'
import { die, flag, jsonMode, progress, projectId, readJson } from './lib'

const id = projectId()
const item = flag('item')
const name = item?.match(/^((character|environment|prop)-[A-Za-z0-9_-]+)\.jpeg$/)?.[1]
if (!item || !name) die('Cần --item=<character|environment|prop>-<id>.jpeg')

const file = 'public/assets/variants.json'
const variants = existsSync(file) ? (readJson(file) as Record<string, number>) : {}
// xoay vòng 1..5; --reset về bản gốc
variants[name] = process.argv.includes('--reset') ? 0 : ((variants[name] ?? 0) % 5) + 1
writeFileSync(file, JSON.stringify(variants, null, 2) + '\n')
// "Bản gốc" cũng bỏ bản thiết kế theo yêu cầu (được cất vào design-backup)
if (process.argv.includes('--reset') && name.startsWith('character-')) backupDesign(name.slice('character-'.length))

progress(0.02, `Đang vẽ lại ${name}...`)
const run = (script: string, ...args: string[]) =>
  execFileSync(process.execPath, ['--import', 'tsx', `scripts/${script}.ts`, ...args], {
    stdio: ['ignore', jsonMode && script === 'make-assets' ? 'ignore' : 'inherit', 'inherit'],
  })
run('make-assets', `--only=${name}`)
run('review', id, '--stage=assets', `--item=${item}`, ...(jsonMode ? ['--json'] : []))
