/**
 * Thư viện chuyển động: mỗi preset là hàm thuần (tiến độ, thời gian) -> độ lệch pose.
 * Các action cộng dồn lên nhau nên có thể vừa nói, vừa vẫy tay, vừa vui.
 * Góc dương = quay theo chiều kim đồng hồ; armR là tay phía trước (hướng mặt).
 */
import { Easing } from 'remotion'
import type { ACTION_PRESETS, EASINGS } from '../schema'

export type JointName =
  | 'root' | 'body' | 'head' | 'armL' | 'armR' | 'foreL' | 'foreR'
  | 'legL' | 'legR' | 'tail' | 'hat' | 'beard' | 'eyes' | 'mouth' | 'browL' | 'browR'

export type Joint = { x: number; y: number; rot: number; sx: number; sy: number }
export type Eyes = 'open' | 'closed' | 'happy' | 'wide'
export type Mouth = 'closed' | 'small' | 'open' | 'wide' | 'smile' | 'frown' | 'o'
export type Pose = { joints: Record<JointName, Joint>; eyes?: Eyes; mouth?: Mouth }

const NAMES: JointName[] = [
  'root', 'body', 'head', 'armL', 'armR', 'foreL', 'foreR',
  'legL', 'legR', 'tail', 'hat', 'beard', 'eyes', 'mouth', 'browL', 'browR',
]

export const emptyPose = (): Pose => ({
  joints: Object.fromEntries(NAMES.map((n) => [n, { x: 0, y: 0, rot: 0, sx: 1, sy: 1 }])) as Pose['joints'],
})

export const ease: Record<(typeof EASINGS)[number], (t: number) => number> = {
  linear: (t) => t,
  easeInOut: Easing.inOut(Easing.cubic),
  easeOut: Easing.out(Easing.cubic),
  easeIn: Easing.in(Easing.cubic),
  overshoot: Easing.out(Easing.back(1.8)),
  anticipate: Easing.inOut(Easing.back(1.6)),
}

type Delta = Partial<Record<JointName, Partial<Joint>>> & { face?: { eyes?: Eyes; mouth?: Mouth } }

/** p: 0..1 đã qua easing; raw: 0..1 tuyến tính; t: giây từ lúc bắt đầu */
type Preset = (c: { p: number; raw: number; t: number }) => Delta

const TAU = Math.PI * 2
const sin = (t: number, hz: number) => Math.sin(t * hz * TAU)
/** 0 -> 1 -> 0: vào và ra mềm, có overshoot khi vào */
const hold = (raw: number) =>
  raw < 0.25 ? Easing.out(Easing.back(1.4))(raw / 0.25) : raw > 0.75 ? Easing.inOut(Easing.cubic)((1 - raw) / 0.25) : 1

const brows = (rot: number, y = 0): Delta => ({ browL: { rot, y }, browR: { rot: -rot, y } })

export const PRESETS: Record<(typeof ACTION_PRESETS)[number], Preset> = {
  idle: ({ t }) => ({ head: { rot: sin(t, 0.18) * 3 }, armL: { rot: sin(t, 0.22) * 2 }, armR: { rot: -sin(t, 0.22) * 2 } }),
  breathing: ({ t }) => ({ body: { sy: 1 + sin(t, 0.32) * 0.018 }, head: { y: sin(t, 0.32) * -2 } }),
  blink: ({ raw }) => ({ face: raw > 0.3 && raw < 0.6 ? { eyes: 'closed' } : {} }),
  talk: ({ t }) => ({
    head: { rot: sin(t, 1.3) * 3, y: Math.abs(sin(t, 2.1)) * -4 },
    face: { mouth: (['small', 'open', 'closed', 'wide', 'small'] as const)[Math.floor(t * 9) % 5] },
  }),
  headTurn: ({ raw }) => {
    const w = hold(raw)
    return { head: { rot: -7 * w, x: -10 * w }, eyes: { x: -22 * w }, mouth: { x: -20 * w }, browL: { x: -18 * w }, browR: { x: -18 * w }, beard: { x: -14 * w } }
  },

  wave: ({ raw, t }) => {
    const w = hold(raw)
    return { armR: { rot: -125 * w }, foreR: { rot: (-35 + sin(t, 2.4) * 32) * w }, head: { rot: 4 * w } }
  },
  point: ({ raw }) => {
    const w = hold(raw)
    return { armR: { rot: -82 * w }, foreR: { rot: -6 * w }, body: { rot: 4 * w }, head: { rot: 4 * w } }
  },
  raiseHand: ({ raw }) => {
    const w = hold(raw)
    return { armR: { rot: -150 * w }, foreR: { rot: -20 * w }, body: { rot: -3 * w } }
  },
  nod: ({ raw, t }) => ({ head: { y: Math.max(0, sin(t, 1.8)) * 14 * hold(raw), rot: sin(t, 1.8) * 4 * hold(raw) } }),
  shakeHead: ({ raw, t }) => {
    const w = hold(raw)
    const x = sin(t, 2) * 14 * w
    return { head: { x, rot: sin(t, 2) * 5 * w }, eyes: { x: x * 0.8 }, mouth: { x: x * 0.8 } }
  },
  shrug: ({ raw }) => {
    const w = hold(raw)
    return { armL: { rot: 40 * w, y: -14 * w }, armR: { rot: -40 * w, y: -14 * w }, foreL: { rot: 55 * w }, foreR: { rot: -55 * w }, head: { rot: 9 * w, y: 8 * w }, ...brows(-8 * w, -6 * w) }
  },
  /** đưa tay ra sờ, vuốt qua lại */
  reach: ({ raw, t }) => {
    const w = hold(raw)
    return { armR: { rot: (-84 + sin(t, 0.9) * 13) * w }, foreR: { rot: (-12 + sin(t, 0.9) * 16) * w }, body: { rot: 7 * w }, head: { rot: 6 * w } }
  },

  happy: ({ raw, t }) => ({ root: { y: -Math.abs(sin(t, 1.6)) * 8 * hold(raw) }, ...brows(-4, -5), face: { eyes: 'happy', mouth: 'smile' } }),
  sad: ({ raw }) => {
    const w = hold(raw)
    return { head: { rot: 8 * w, y: 16 * w }, body: { sy: 1 - 0.04 * w }, ...brows(-16 * w, 2), face: { mouth: 'frown' } }
  },
  angry: ({ raw, t }) => {
    const w = hold(raw)
    return { body: { rot: 5 * w, x: sin(t, 9) * 3 * w }, armL: { rot: 22 * w }, armR: { rot: -22 * w }, foreL: { rot: -50 * w }, foreR: { rot: 50 * w }, ...brows(20 * w, 6 * w), face: { mouth: 'frown' } }
  },
  surprised: ({ raw }) => {
    const w = hold(raw)
    return { root: { y: -22 * w }, head: { y: -10 * w }, armL: { rot: 35 * w }, armR: { rot: -35 * w }, ...brows(0, -14 * w), face: { eyes: 'wide', mouth: 'o' } }
  },
  confused: ({ raw, t }) => {
    const w = hold(raw)
    return { head: { rot: 13 * w }, armR: { rot: -40 * w }, foreR: { rot: (-105 + sin(t, 2) * 9) * w }, browL: { y: -12 * w }, browR: { rot: 12 * w }, face: { mouth: 'small' } }
  },
  laughing: ({ raw, t }) => {
    const w = hold(raw)
    return { root: { y: -Math.abs(sin(t, 3.2)) * 12 * w }, body: { sy: 1 + sin(t, 3.2) * 0.03 * w }, head: { rot: (-9 + sin(t, 3.2) * 4) * w }, armL: { rot: 18 * w }, armR: { rot: -18 * w }, foreL: { rot: -70 * w }, foreR: { rot: 70 * w }, face: { eyes: 'happy', mouth: 'wide' } }
  },
  scared: ({ raw, t }) => {
    const w = hold(raw)
    return { root: { x: sin(t, 11) * 4 * w, sy: 1 - 0.07 * w }, armL: { rot: 55 * w }, armR: { rot: -55 * w }, foreL: { rot: 100 * w }, foreR: { rot: -100 * w }, ...brows(-18 * w, -8 * w), face: { eyes: 'wide', mouth: 'o' } }
  },

  walk: ({ t }) => {
    const s = sin(t, 1.5)
    return { root: { y: -Math.abs(s) * 12 }, legL: { rot: s * 24 }, legR: { rot: -s * 24 }, armL: { rot: -s * 18 }, armR: { rot: -s * 18 }, body: { rot: s * 2 } }
  },
  jump: ({ raw }) => {
    // lấy đà (lún) -> bật giãn -> tiếp đất bẹp
    if (raw < 0.2) return { root: { sy: 1 - 0.14 * Math.sin((raw / 0.2) * Math.PI), sx: 1 + 0.1 * Math.sin((raw / 0.2) * Math.PI) } }
    if (raw < 0.8) {
      const a = Math.sin(((raw - 0.2) / 0.6) * Math.PI)
      return { root: { y: -150 * a, sy: 1 + 0.08 * a, sx: 1 - 0.05 * a }, armL: { rot: 110 * a }, armR: { rot: -110 * a }, legL: { rot: 14 * a }, legR: { rot: -14 * a } }
    }
    const l = Math.sin(((raw - 0.8) / 0.2) * Math.PI)
    return { root: { sy: 1 - 0.12 * l, sx: 1 + 0.09 * l } }
  },
  fall: ({ raw }) => {
    const down = raw < 0.45 ? Easing.in(Easing.quad)(raw / 0.45) : raw < 0.75 ? 1 : 1 - Easing.inOut(Easing.cubic)((raw - 0.75) / 0.25)
    return { root: { rot: -82 * down }, armL: { rot: 90 * down }, armR: { rot: -120 * down }, legR: { rot: -30 * down }, face: down > 0.3 ? { eyes: 'wide', mouth: 'o' } : {} }
  },
  bounce: ({ raw, t }) => {
    const a = Math.abs(sin(t, 1.7)) * hold(raw)
    return { root: { y: -40 * a, sy: 0.95 + 0.1 * a, sx: 1.04 - 0.07 * a } }
  },
  turnAround: ({ p }) => {
    const c = Math.cos(p * TAU)
    return { root: { sx: Math.sign(c || 1) * Math.max(0.08, Math.abs(c)), y: -Math.sin(p * Math.PI) * 14 } }
  },
}

export function addDelta(pose: Pose, delta: Delta, weight: number) {
  for (const [name, d] of Object.entries(delta)) {
    if (name === 'face') continue
    const j = pose.joints[name as JointName]
    const v = d as Partial<Joint>
    j.x += (v.x ?? 0) * weight
    j.y += (v.y ?? 0) * weight
    j.rot += (v.rot ?? 0) * weight
    j.sx *= v.sx === undefined ? 1 : v.sx < 0 ? v.sx : 1 + (v.sx - 1) * weight
    j.sy *= v.sy === undefined ? 1 : 1 + (v.sy - 1) * weight
  }
  if (delta.face?.eyes) pose.eyes = delta.face.eyes
  if (delta.face?.mouth) pose.mouth = delta.face.mouth
}
