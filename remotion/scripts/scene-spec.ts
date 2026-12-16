/**
 * Dạng "phẳng" của một cảnh để Claude sửa: mọi trường đều bắt buộc, đổi qua lại không mất thông tin.
 * Lời thoại, tiêu đề, âm thanh, bối cảnh không nằm trong đây nên Claude không đổi được.
 */
import { z } from 'zod'
import { ACTION_PRESETS, CAMERA_PRESETS, EASINGS, TRANSITIONS, type Scene, type TimeRef } from '../src/schema'

const time = z.object({
  line: z.number().describe('neo vào câu thoại số mấy (từ 0); -1 = tính từ đầu cảnh'),
  edge: z.enum(['start', 'end']).describe('đầu hay cuối câu; bỏ qua khi line = -1'),
  offset: z.number().describe('giây cộng thêm; khi line = -1 đây là giây tính từ đầu cảnh'),
})

export const sceneEditSchema = z.object({
  summary: z.string().describe('một câu tiếng Việt nói đã đổi gì; nếu không làm được phần nào thì nói rõ'),
  transition: z.object({ type: z.enum(TRANSITIONS), duration: z.number() }),
  shots: z.array(
    z.object({
      preset: z.enum(CAMERA_PRESETS),
      at: time,
      intensity: z.number().describe('0..2'),
      target: z.string().describe('id nhân vật hoặc đạo cụ; "x,y" = một điểm; rỗng = toàn cảnh'),
    }),
  ),
  characters: z.array(
    z.object({
      id: z.string(),
      x: z.number(),
      y: z.number(),
      scale: z.number(),
      facing: z.enum(['left', 'right']),
      mood: z.enum(['neutral', 'happy', 'sad', 'angry', 'surprised', 'confused']),
      walksIn: z.boolean().describe('true = đi từ (fromX, fromY) tới (x, y)'),
      fromX: z.number(),
      fromY: z.number(),
      moveAt: time,
      moveDuration: z.number(),
      actions: z.array(
        z.object({
          preset: z.enum(ACTION_PRESETS),
          at: time,
          duration: z.number(),
          intensity: z.number().describe('0..3, bình thường là 1'),
          delay: z.number(),
          easing: z.enum(EASINGS),
          loop: z.boolean(),
        }),
      ),
    }),
  ),
  props: z.array(
    z.object({
      id: z.string(),
      asset: z.string(),
      x: z.number(),
      y: z.number(),
      scale: z.number(),
      depth: z.number().describe('0..2, 1 = ngang hàng nhân vật'),
      order: z.enum(['behind', 'front']).describe('vẽ sau hay trước nhân vật'),
    }),
  ),
})
export type SceneEdit = z.infer<typeof sceneEditSchema>

const toTime = (ref: TimeRef) =>
  typeof ref === 'number' ? { line: -1, edge: 'start' as const, offset: ref } : { line: ref.line, edge: ref.edge, offset: ref.offset }

export function flatten(scene: Scene): Omit<SceneEdit, 'summary'> {
  return {
    transition: scene.transition,
    shots: scene.shots.map((s) => ({
      preset: s.preset,
      at: toTime(s.at),
      intensity: s.intensity,
      target: !s.target ? '' : typeof s.target === 'string' ? s.target : `${s.target.x},${s.target.y}`,
    })),
    characters: scene.characters.map((c) => ({
      id: c.id,
      ...c.position,
      scale: c.scale,
      facing: c.facing,
      mood: c.mood,
      walksIn: !!c.from,
      fromX: c.from?.x ?? c.position.x,
      fromY: c.from?.y ?? c.position.y,
      moveAt: toTime(c.moveAt),
      moveDuration: c.moveDuration,
      actions: c.actions.map((a) => ({ ...a, at: toTime(a.at) })),
    })),
    props: scene.props.map(({ position, ...p }) => ({ ...p, ...position })),
  }
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min))

const clampPoint = (x: number, y: number) => ({ x: clamp(x, -1000, 2900), y: clamp(y, 0, 1400) })

function toRef(t: FlatShot['at'], scene: Scene) {
  const last = scene.lines.length - 1
  return t.line < 0 || last < 0 ? Math.max(0, t.offset) : { line: Math.round(clamp(t.line, 0, last)), edge: t.edge, offset: t.offset }
}

export type FlatShot = SceneEdit['shots'][number]

/** Một góc máy dạng phẳng → project.json. `targets` là id nhân vật và đạo cụ đang có trong cảnh. */
export function toShot(s: FlatShot, scene: Scene, targets: Set<string>) {
  const xy = /^(-?[\d.]+),(-?[\d.]+)$/.exec(s.target)
  const target = xy ? clampPoint(Number(xy[1]), Number(xy[2])) : targets.has(s.target) ? s.target : undefined
  return { preset: s.preset, at: toRef(s.at, scene), intensity: clamp(s.intensity, 0, 2), ...(target && { target }) }
}

/** Đổi ngược về các trường của project.json, kẹp số và bỏ tham chiếu sai. */
export function unflatten(edit: SceneEdit, scene: Scene, speakers: Set<string>, castIds: Set<string>) {
  const at = (t: FlatShot['at']) => toRef(t, scene)
  const point = clampPoint

  const characters = [...new Map(edit.characters.filter((c) => castIds.has(c.id)).map((c) => [c.id, c])).values()].map((c) => ({
    id: c.id,
    position: point(c.x, c.y),
    scale: clamp(c.scale, 0.3, 2),
    facing: c.facing,
    mood: c.mood,
    ...(c.walksIn && { from: point(c.fromX, c.fromY) }),
    moveAt: at(c.moveAt),
    moveDuration: clamp(c.moveDuration, 0.2, 20),
    actions: c.actions.map((a) => ({
      preset: a.preset,
      at: at(a.at),
      duration: clamp(a.duration, 0.2, 20),
      intensity: clamp(a.intensity, 0, 3),
      delay: clamp(a.delay, 0, 20),
      easing: a.easing,
      loop: a.loop,
    })),
  }))
  // người đang nói và vốn có mặt thì không được biến mất
  for (const before of scene.characters)
    if (speakers.has(before.id) && !characters.some((c) => c.id === before.id)) characters.push(before as (typeof characters)[number])

  const props = edit.props.map((p) => ({
    id: p.id,
    asset: p.asset,
    position: point(p.x, p.y),
    scale: clamp(p.scale, 0.2, 3),
    depth: clamp(p.depth, 0, 2),
    order: p.order,
  }))

  const targets = new Set([...characters.map((c) => c.id), ...props.map((p) => p.id)])
  const shots = edit.shots.map((s) => toShot(s, scene, targets))
  if (!shots.length) throw new Error('Cảnh phải có ít nhất một góc máy')

  return {
    transition: { type: edit.transition.type, duration: clamp(edit.transition.duration, 0.1, 3) },
    shots,
    characters,
    props,
  }
}
