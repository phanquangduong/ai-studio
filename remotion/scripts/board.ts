/** Storyboard dạng chữ, và trạng thái duyệt kịch bản / storyboard của dự án viết tay (không có story.json). */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Project } from '../src/schema'
import { nameOf } from './library-lib'

export function textBoard(project: Project) {
  const name = (key: string) => project.cast[key]?.name ?? key
  return project.scenes.map((s) => ({
    id: s.id,
    setting: nameOf('environment', s.environment),
    transition: s.transition.type,
    characters: s.characters.map((c) => ({
      name: name(c.id),
      x: c.position.x,
      mood: c.mood,
      enters: !!c.from,
      actions: c.actions.map((a) => a.preset),
    })),
    props: s.props.map((p) => nameOf('prop', p.asset)),
    shots: s.shots.map((shot) => ({
      preset: shot.preset,
      line: typeof shot.at === 'object' ? shot.at.line : null,
      target: typeof shot.target === 'string' && project.cast[shot.target] ? name(shot.target) : null,
    })),
    lines: s.lines.map((l) => ({ speaker: name(l.speaker), text: l.text })),
  }))
}

const hash = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 16)
export const linesHash = (p: Project) => hash(p.scenes.map((s) => s.lines.map((l) => [l.speaker, l.text])))
/** Dàn cảnh, không tính nội dung câu: sửa chữ không làm mất duyệt storyboard. */
export const stagingHash = (p: Project) => hash(p.scenes.map((s) => ({ ...s, lines: s.lines.length })))

export type Approved = { script: string | null; board: string | null }
export const writtenFile = (id: string) => `projects/${id}/written.json`
export const loadApproved = (id: string): Approved =>
  existsSync(writtenFile(id)) ? (JSON.parse(readFileSync(writtenFile(id), 'utf8')) as Approved) : { script: null, board: null }
export const saveApproved = (id: string, approved: Approved) =>
  writeFileSync(writtenFile(id), JSON.stringify(approved, null, 2) + '\n')

/** null nếu dự án tạo từ ý tưởng (đã có luồng riêng trong story.ts). */
export function writtenState(id: string, project: Project) {
  if (existsSync(`projects/${id}/story.json`)) return null
  const approved = loadApproved(id)
  return {
    scenes: textBoard(project),
    scriptApproved: approved.script === linesHash(project),
    boardApproved: approved.board === stagingHash(project),
  }
}
