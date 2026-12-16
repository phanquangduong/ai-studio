/** Tính pose và vị trí của một nhân vật tại thời điểm t (giây trong cảnh). */
import { addDelta, ease, emptyPose, PRESETS, type Pose } from '../animation/pose'
import { resolveTime, type SceneTime } from '../engine/timeline'
import type { Action, Actor, Manifest } from '../schema'
import { lineKey } from '../engine/timeline'

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7)

export function actorPosition(actor: Actor, time: SceneTime, t: number) {
  if (!actor.from) return { ...actor.position, moving: false }
  const start = resolveTime(actor.moveAt, time)
  const raw = Math.min(1, Math.max(0, (t - start) / actor.moveDuration))
  const p = ease.easeInOut(raw)
  return {
    x: actor.from.x + (actor.position.x - actor.from.x) * p,
    y: actor.from.y + (actor.position.y - actor.from.y) * p,
    moving: raw > 0 && raw < 1,
  }
}

function applyAction(pose: Pose, action: Action, time: SceneTime, t: number) {
  const start = resolveTime(action.at, time) + action.delay
  let local = t - start
  if (local < 0) return
  if (action.loop) local %= action.duration
  else if (local > action.duration) return
  const raw = local / action.duration
  addDelta(pose, PRESETS[action.preset]({ raw, p: ease[action.easing](raw), t: t - start }), action.intensity)
}

/** Biên độ giọng của câu mà actor đang nói, hoặc null. */
function voiceLevel(actor: Actor, time: SceneTime, manifest: Manifest, t: number) {
  const line = time.lines.find((l) => l.speaker === actor.id && t >= l.start && t < l.end)
  if (!line) return null
  return manifest.lines[lineKey(time.id, line.index)].envelope[Math.floor((t - line.start) * 30)] ?? 0
}

const MOODS = {
  neutral: {},
  happy: { eyes: 'happy', mouth: 'smile' },
  sad: { mouth: 'frown' },
  angry: { mouth: 'frown' },
  surprised: { eyes: 'wide', mouth: 'o' },
  confused: { mouth: 'small' },
} as const

function basePose(actor: Actor, time: SceneTime, manifest: Manifest, t: number): Pose {
  const pose = emptyPose()
  pose.eyes = 'open'
  pose.mouth = 'closed'
  Object.assign(pose, MOODS[actor.mood])

  const phase = hash(actor.id) / 100
  addDelta(pose, PRESETS.breathing({ raw: 0.5, p: 0.5, t: t + phase }), 1)
  addDelta(pose, PRESETS.idle({ raw: 0.5, p: 0.5, t: t + phase }), 1)
  // chớp mắt theo chu kỳ riêng của từng nhân vật (xác định, không ngẫu nhiên)
  if ((t + phase) % (3.1 + (hash(actor.id) % 13) / 10) < 0.13) pose.eyes = 'closed'
  pose.joints.tail.rot += Math.sin((t + phase) * 2.2) * 7 // chỉ rig có đuôi mới thấy
  if (actorPosition(actor, time, t).moving) addDelta(pose, PRESETS.walk({ raw: 0.5, p: 0.5, t }), 1)

  for (const action of actor.actions) applyAction(pose, action, time, t)

  const level = voiceLevel(actor, time, manifest, t)
  if (level !== null) {
    // miệng theo biên độ âm thanh (gần đúng, không phải lip-sync theo âm vị)
    pose.mouth = level > 0.55 ? 'wide' : level > 0.3 ? 'open' : level > 0.1 ? 'small' : 'closed'
    pose.joints.head.y -= level * 7
    pose.joints.head.rot += Math.sin(t * 7) * level * 3
  }
  return pose
}

export function characterPose(actor: Actor, time: SceneTime, manifest: Manifest, t: number): Pose {
  const pose = basePose(actor, time, manifest, t)
  // chuyển động phụ: mũ và râu trễ theo đầu
  const before = basePose(actor, time, manifest, Math.max(0, t - 0.1)).joints
  const now = pose.joints
  const lagRot = before.head.rot - now.head.rot
  const lagY = before.head.y + before.root.y - now.head.y - now.root.y
  now.hat.rot += lagRot * 0.9
  now.hat.y += lagY * 0.25
  now.beard.rot += lagRot * 1.8 - lagY * 0.15
  return pose
}
