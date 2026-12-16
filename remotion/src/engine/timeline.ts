/** Lập lịch theo frame: thời lượng cảnh suy ra từ độ dài giọng đọc. Hàm thuần. */
import type { Manifest, Project, Scene, TimeRef } from '../schema'

export type LineTime = { index: number; speaker: string; start: number; end: number }
export type SceneTime = {
  id: string
  /** frame bắt đầu trên timeline chung (đã trừ phần chồng của transition) */
  from: number
  frames: number
  seconds: number
  transitionFrames: number
  lines: LineTime[]
}
export type Timeline = { frames: number; scenes: SceneTime[] }

export const lineKey = (sceneId: string, i: number) => `${sceneId}:${i}`

export function buildTimeline(project: Project, manifest: Manifest): Timeline {
  const fps = project.project.fps
  const overlap = (s: Scene | undefined, i: number) =>
    !s || i === 0 || s.transition.type === 'none' ? 0 : s.transition.duration

  let from = 0
  const scenes = project.scenes.map((scene, i): SceneTime => {
    // thoại không được chồng lên đoạn chuyển cảnh
    let cursor = Math.max(scene.leadIn, overlap(scene, i))
    let lastEnd = cursor
    const lines = scene.lines.map((line, index) => {
      const audio = manifest.lines[lineKey(scene.id, index)]
      const start = cursor
      const end = start + audio.duration
      lastEnd = end
      cursor = end + line.pause
      return { index, speaker: line.speaker, start, end }
    })
    const tail = Math.max(scene.tail, overlap(project.scenes[i + 1], i + 1))
    const seconds = Math.max(scene.duration, lines.length ? lastEnd + tail : 0)
    const frames = Math.ceil(seconds * fps)
    const transitionFrames = Math.round(overlap(scene, i) * fps)
    from -= transitionFrames
    const out = { id: scene.id, from, frames, seconds: frames / fps, transitionFrames, lines }
    from += frames
    return out
  })
  return { frames: from, scenes }
}

/** Đổi TimeRef sang giây trong cảnh. */
export function resolveTime(ref: TimeRef, time: SceneTime): number {
  if (typeof ref === 'number') return ref
  const line = time.lines[ref.line]
  if (!line) throw new Error(`Cảnh "${time.id}": không có câu thoại số ${ref.line}`)
  return Math.max(0, line[ref.edge] + ref.offset)
}
