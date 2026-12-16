/** npm run review -- <dự án> [--stage=assets|storyboard] [--item=<file ảnh>]  → out/review/ */
import { mkdirSync, writeFileSync } from 'node:fs'
import { bundle } from '@remotion/bundler'
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer'
import { checkReferences } from '../src/engine/validate'
import { loadItems, reviewDir, STAGES, type Stage } from './approval'
import { buildJobs } from './jobs'
import { die, flag, loadProject, progress, projectId, validate } from './lib'
import { themedPublic } from './theme-lib'

const id = projectId()
const only = flag('item')
const stages = flag('stage') ? [flag('stage') as Stage] : [...STAGES]

progress(0.02, 'Đang chuẩn bị...')

const browser = await openBrowser('chrome')

for (const stage of stages) {
  if (!STAGES.includes(stage)) die('--stage phải là assets hoặc storyboard')
  const errors = stage === 'assets' ? checkReferences(loadProject(id)) : validate(id)
  if (errors.length) die(errors.join('\n'))

  const all = buildJobs(id, stage)
  // --outdated: chỉ ảnh chưa có hoặc đã cũ
  const previous = new Map(loadItems(id, stage).map((i) => [i.file, i.hash]))
  const outdated = process.argv.includes('--outdated')
  const jobs = all.filter((j) => (only ? j.file === only : !outdated || previous.get(j.file) !== j.hash))
  if (!jobs.length) {
    if (outdated) continue
    die('Không có ảnh này trong dự án')
  }
  // ảnh tạo hình dùng entry riêng, storyboard dùng video thật
  const serveUrl = await bundle({
    entryPoint: stage === 'assets' ? 'src/review/index.tsx' : 'src/index.ts',
    publicDir: themedPublic(id, loadProject(id)),
  })
  const dir = reviewDir(id, stage)
  mkdirSync(dir, { recursive: true })

  // giữ thông tin ảnh cũ, cập nhật từng ảnh ngay khi xong
  const known = new Map(loadItems(id, stage).map((i) => [i.file, i]))
  const writeIndex = () =>
    writeFileSync(`${dir}/index.json`, JSON.stringify({ items: all.flatMap((j) => known.get(j.file) ?? []) }))

  for (const [i, { composition, inputProps, frame, ...item }] of jobs.entries()) {
    const selected = await selectComposition({ serveUrl, id: composition, inputProps, puppeteerInstance: browser })
    await renderStill({
      serveUrl, composition: selected, inputProps, frame, puppeteerInstance: browser,
      imageFormat: 'jpeg', scale: 1080 / selected.height, // ảnh duyệt 1080p
      output: `${dir}/${item.file}`,
    })
    known.set(item.file, item)
    writeIndex()
    progress(0.1 + (0.9 * (i + 1)) / jobs.length, `${item.group}: ${item.label}`)
  }
  if (!process.argv.includes('--json')) console.log(`Ảnh duyệt: ${dir}`)
}
await browser.close({ silent: true })
