/** Ảnh nhỏ của từng hình trong kho (out/library/<loại>-<mã>.jpeg), để chọn dùng lại. */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { bundle } from '@remotion/bundler'
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer'
import { rigSchema } from '../src/schema'
import { registry, type LibraryItem } from './library-lib'

export const thumbFile = (i: Pick<LibraryItem, 'type' | 'id'>) => `out/library/${i.type}-${i.id}.jpeg`

/** Thời điểm sửa gần nhất của các file hình; ảnh nhỏ cũ hơn thì chụp lại. */
function changedAt({ type, id }: LibraryItem): number {
  const paths =
    type === 'character' ? [`public/assets/characters/${id}`]
    : type === 'prop' ? [`public/assets/props/${id}`, `public/assets/props/${id}.svg`]
    : id === 'paper' ? ['public/assets/env/backdrop.svg']
    : registry().environments[id] ? [`public/assets/env/${id}`] : ['public/assets/env']
  const files = paths.filter(existsSync).flatMap((p) =>
    statSync(p).isDirectory() ? readdirSync(p, { recursive: true, encoding: 'utf8' }).map((f) => `${p}/${f}`) : [p],
  )
  return Math.max(0, ...files.map((f) => statSync(f).mtimeMs))
}

export async function renderThumbs(items: LibraryItem[], onDone: (done: number, total: number) => void = () => {}) {
  const todo = items.filter((i) => !existsSync(thumbFile(i)) || statSync(thumbFile(i)).mtimeMs < changedAt(i))
  if (!todo.length) return
  mkdirSync('out/library', { recursive: true })
  const serveUrl = await bundle({ entryPoint: 'src/review/index.tsx' })
  const browser = await openBrowser('chrome')
  for (const [n, item] of todo.entries()) {
    const rig = item.type === 'character'
      ? rigSchema.parse(JSON.parse(readFileSync(`public/assets/characters/${item.id}/rig.json`, 'utf8')))
      : undefined
    const inputProps = { kind: item.type, id: item.id, rig }
    const composition = await selectComposition({ serveUrl, id: 'Sheet', inputProps, puppeteerInstance: browser })
    await renderStill({
      serveUrl, composition, inputProps, puppeteerInstance: browser, imageFormat: 'jpeg', scale: 0.5, output: thumbFile(item),
    })
    onDone(n + 1, todo.length)
  }
  await browser.close({ silent: true })
}
