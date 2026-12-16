import { buildTimeline } from '../src/engine/timeline'
import { loadManifest, loadProject, projectId, validate } from './lib'

const id = projectId()
const errors = validate(id)
if (errors.length) {
  console.error(`Dự án "${id}" chưa hợp lệ:\n- ${errors.join('\n- ')}`)
  process.exit(1)
}
const project = loadProject(id)
const timeline = buildTimeline(project, loadManifest(id))
console.log(`Hợp lệ. ${timeline.scenes.length} cảnh, ${(timeline.frames / project.project.fps).toFixed(1)} giây.`)
for (const s of timeline.scenes) console.log(`  ${s.id.padEnd(14)} bắt đầu ${(s.from / project.project.fps).toFixed(1)}s, dài ${s.seconds.toFixed(1)}s`)
