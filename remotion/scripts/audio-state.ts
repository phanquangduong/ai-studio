/** Trạng thái giọng đọc của một dự án: từng câu có audio khớp chưa, đã duyệt chưa. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { lineKey } from '../src/engine/timeline'
import type { Manifest, Project } from '../src/schema'

const approvalFile = (id: string) => `projects/${id}/audio-approval.json`

function audioLines(project: Project, manifest: Manifest) {
  return project.scenes.flatMap((scene, s) =>
    scene.lines.map((line, index) => {
      const cast = project.cast[line.speaker]
      const audio = manifest.lines[lineKey(scene.id, index)]
      const exists = !!audio && existsSync(`public/${audio.file}`)
      return {
        scene: scene.id,
        sceneNumber: s + 1,
        index,
        speaker: line.speaker,
        name: cast?.name ?? line.speaker,
        text: line.text,
        file: exists ? basename(audio.file) : null,
        /** đổi khi câu được đọc lại, dùng để tránh cache */
        version: exists ? Math.round(statSync(`public/${audio.file}`).mtimeMs) : 0,
        ready: exists && audio.text === line.text && audio.voice === cast?.voice,
      }
    }),
  )
}

/** Vân tay của đúng những gì đã nghe. */
export function audioHash(project: Project, manifest: Manifest) {
  const heard = project.scenes.flatMap((s) => s.lines.map((_, i) => manifest.lines[lineKey(s.id, i)] ?? null))
  return createHash('sha1').update(JSON.stringify(heard)).digest('hex').slice(0, 16)
}

export const approveAudio = (id: string, project: Project, manifest: Manifest) => {
  if (audioLines(project, manifest).some((l) => !l.ready)) throw new Error('Còn câu chưa có giọng đọc khớp. Hãy tạo giọng đọc trước.')
  writeFileSync(approvalFile(id), JSON.stringify({ hash: audioHash(project, manifest) }) + '\n')
}

export function audioState(id: string, project: Project, manifest: Manifest) {
  const lines = audioLines(project, manifest)
  const speaking = new Set(lines.map((l) => l.speaker))
  const approved = existsSync(approvalFile(id))
    ? (JSON.parse(readFileSync(approvalFile(id), 'utf8')) as { hash: string }).hash
    : null
  return {
    cast: Object.entries(project.cast)
      .filter(([key]) => speaking.has(key))
      .map(([key, c]) => ({ key, name: c.name, voice: c.voice })),
    lines,
    approved: lines.every((l) => l.ready) && approved === audioHash(project, manifest),
  }
}
