/**
 * Sửa lời thoại và duyệt kịch bản / storyboard của dự án viết tay.
 * npm run written -- <dự án> --step=save|approve-script|approve-storyboard
 * save nhận {"scenes": {"<id cảnh>": ["câu 1", ...]}} trong biến môi trường STORY_INPUT. Số câu phải giữ nguyên.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { projectSchema } from '../src/schema'
import { linesHash, loadApproved, saveApproved, stagingHash } from './board'
import { die, flag, projectId, readJson } from './lib'

const id = projectId()
if (existsSync(`projects/${id}/story.json`)) die('Dự án này sửa kịch bản ở luồng ý tưởng')
const file = `projects/${id}/project.json`
const raw = readJson(file) as { scenes: { id: string; lines?: { text: string }[] }[] }
const project = projectSchema.parse(raw)
const step = flag('step')

if (step === 'save') {
  const { scenes } = JSON.parse(process.env.STORY_INPUT || '{}') as { scenes?: Record<string, unknown> }
  for (const [sceneId, texts] of Object.entries(scenes ?? {})) {
    const scene = raw.scenes.find((s) => s.id === sceneId)
    if (!scene || !Array.isArray(texts) || texts.length !== (scene.lines?.length ?? 0))
      die(`Cảnh "${sceneId}" không khớp: chỉ sửa được nội dung câu, không thêm hay bớt câu`)
    texts.forEach((value, i) => {
      const text = String(value).trim()
      if (!text || text.length > 500) die(`Cảnh "${sceneId}", câu ${i + 1}: câu phải có 1 đến 500 ký tự`)
      scene!.lines![i].text = text
    })
  }
  projectSchema.parse(raw)
  writeFileSync(file, JSON.stringify(raw, null, 2) + '\n')
} else if (step === 'approve-script') {
  saveApproved(id, { ...loadApproved(id), script: linesHash(project) })
} else if (step === 'approve-storyboard') {
  saveApproved(id, { ...loadApproved(id), board: stagingHash(project) })
} else {
  die('--step không hợp lệ')
}
console.log(JSON.stringify({ ok: true }))
