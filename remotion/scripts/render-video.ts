/**
 * npm run movie -- <dự án> [--scale=1 (720p) | 3 (4K); mặc định 1080p] [--crf=18] [--frames=0-90] [--out=file.mp4]
 * Ảnh tĩnh để soát: thêm --stills=30,200,400
 * Xem thử một cảnh (không cần duyệt): thêm --scene=<id cảnh>
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { buildTimeline } from '../src/engine/timeline'
import { assertApproved, videoHash } from './approval'
import { sceneHash, scenePreview } from './jobs'
import { die, flag, loadManifest, loadProject, progress, projectId, validate } from './lib'
import { themedPublic } from './theme-lib'

const id = projectId()
const errors = validate(id)
if (errors.length) die(`Không render được:\n- ${errors.join('\n- ')}`)
// ảnh tĩnh và xem thử một cảnh thì không cần duyệt
const sceneId = flag('scene')
const draft = !!flag('stills') || !!sceneId
if (!draft) assertApproved(id)
const approvedHash = draft ? '' : videoHash(id)

const inputProps = { project: loadProject(id), manifest: loadManifest(id) }
const serveUrl = await bundle({ entryPoint: 'src/index.ts', publicDir: themedPublic(id, inputProps.project) })
const composition = await selectComposition({ serveUrl, id: 'Movie', inputProps })
// mặc định xuất 1080p, dù dự án khai báo khung nhỏ hơn (ảnh soát --stills giữ cỡ gốc)
const scale = Number(flag('scale') ?? (flag('stills') ? 1 : 1080 / composition.height))
mkdirSync('out', { recursive: true })

const stills = flag('stills')
if (stills) {
  for (const frame of stills.split(',').map(Number)) {
    await renderStill({ serveUrl, composition, inputProps, frame, scale, output: `out/stills/${id}-${frame}.png` })
    console.log(`out/stills/${id}-${frame}.png`)
  }
} else {
  let range = flag('frames')?.split('-').map(Number) as [number, number] | undefined
  let output = flag('out') ?? `out/${id}.mp4`
  if (sceneId) {
    const time = buildTimeline(inputProps.project, inputProps.manifest).scenes.find((s) => s.id === sceneId)
    if (!time || !/^[A-Za-z0-9_-]+$/.test(sceneId)) die('Không có cảnh này trong dự án')
    range = [time.from, Math.min(composition.durationInFrames, time.from + time.frames) - 1]
    output = scenePreview(id, sceneId)
    mkdirSync(`out/scenes/${id}`, { recursive: true })
  }
  let shown = -1
  progress(0.01, 'Đang chuẩn bị...')
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: 'h264',
    crf: Number(flag('crf') ?? 20),
    scale,
    frameRange: range,
    outputLocation: output,
    onProgress: ({ progress: done }) => {
      const pct = Math.floor(done * 100)
      if (pct >= shown + 2 || (pct === 100 && shown < 100)) progress(done, `Render ${(shown = pct)}%`)
    },
  })
  // đánh dấu video ứng với nội dung nào (chỉ với bản đầy đủ)
  if (!range && !flag('out')) writeFileSync(`out/${id}.json`, JSON.stringify({ hash: approvedHash }))
  if (sceneId) writeFileSync(`${output}.json`, JSON.stringify({ hash: sceneHash(id, sceneId) }))
  progress(1, `Xong: ${output}`)
}
