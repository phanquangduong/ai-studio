/**
 * Định dạng dự án (version 1). Toạ độ dùng khung thiết kế 1920x1080,
 * engine tự co giãn theo project.width/height.
 */
import { z } from 'zod'

export const ACTION_PRESETS = [
  'idle', 'breathing', 'blink', 'talk', 'headTurn',
  'wave', 'point', 'raiseHand', 'nod', 'shakeHead', 'shrug', 'reach',
  'happy', 'sad', 'angry', 'surprised', 'confused', 'laughing', 'scared',
  'walk', 'jump', 'fall', 'bounce', 'turnAround',
] as const

export const CAMERA_PRESETS = [
  'staticWide', 'medium', 'closeUp', 'extremeCloseUp', 'dollyIn', 'dollyOut',
  'panLeft', 'panRight', 'tiltUp', 'tiltDown', 'tracking', 'parallax',
  'focusTransition', 'shake',
] as const

export const TRANSITIONS = [
  'none', 'paperWipe', 'tornReveal', 'paperFold', 'maskReveal', 'shapeMorph',
  'slide', 'zoom', 'parallax', 'inkReveal', 'collage',
] as const

export const EASINGS = ['linear', 'easeInOut', 'easeOut', 'easeIn', 'overshoot', 'anticipate'] as const

/** Giây tính từ đầu cảnh, hoặc neo vào câu thoại thứ `line`. */
export const timeRef = z.union([
  z.number().min(0),
  z.strictObject({
    line: z.number().int().min(0),
    edge: z.enum(['start', 'end']).default('start'),
    offset: z.number().default(0),
  }),
])

const action = z.strictObject({
  preset: z.enum(ACTION_PRESETS),
  at: timeRef.default(0),
  duration: z.number().positive().default(1.5),
  intensity: z.number().min(0).max(3).default(1),
  delay: z.number().min(0).default(0),
  easing: z.enum(EASINGS).default('easeInOut'),
  loop: z.boolean().default(false),
})

const point = z.strictObject({ x: z.number(), y: z.number() })

const actor = z.strictObject({
  /** khoá trong project.cast */
  id: z.string(),
  position: point,
  scale: z.number().positive().default(1),
  facing: z.enum(['left', 'right']).default('right'),
  /** biểu cảm nền khi không có action cảm xúc */
  mood: z.enum(['neutral', 'happy', 'sad', 'angry', 'surprised', 'confused']).default('neutral'),
  /** đi vào / di chuyển: từ `from` tới `position` */
  from: point.optional(),
  moveAt: timeRef.default(0),
  moveDuration: z.number().positive().default(2),
  actions: z.array(action).default([]),
})

const prop = z.strictObject({
  id: z.string(),
  asset: z.string(),
  position: point,
  scale: z.number().positive().default(1),
  depth: z.number().min(0).max(2).default(1),
  /** vẽ trước (behind) hay sau (front) nhân vật */
  order: z.enum(['behind', 'front']).default('behind'),
})

const shot = z.strictObject({
  preset: z.enum(CAMERA_PRESETS),
  at: timeRef.default(0),
  intensity: z.number().min(0).max(2).default(0.5),
  /** id nhân vật hoặc đạo cụ, hoặc toạ độ */
  target: z.union([z.string(), point]).optional(),
})

const line = z.strictObject({
  speaker: z.string(),
  text: z.string().min(1),
  /** từ cần nhấn mạnh trong phụ đề */
  emphasis: z.array(z.string()).default([]),
  /** khoảng lặng sau câu (giây) */
  pause: z.number().min(0).default(0.35),
})

const sfx = z.strictObject({
  file: z.string(),
  at: timeRef.default(0),
  volume: z.number().min(0).max(1).default(0.7),
})

const title = z.strictObject({
  kind: z.enum(['title', 'chapter', 'keyword', 'caption', 'moral', 'diagram']),
  text: z.string(),
  subtext: z.string().optional(),
  /** chỉ dùng cho diagram */
  items: z.array(z.strictObject({ label: z.string(), value: z.string(), image: z.string().optional() })).optional(),
  at: timeRef.default(0),
  duration: z.number().positive().default(3),
  position: point.optional(),
})

const scene = z.strictObject({
  id: z.string(),
  environment: z.string(),
  /** thời lượng tối thiểu; thoại dài hơn sẽ tự kéo dài cảnh */
  duration: z.number().positive().default(4),
  /** hiệu ứng khi VÀO cảnh này */
  transition: z
    .strictObject({ type: z.enum(TRANSITIONS), duration: z.number().min(0.1).max(3).default(0.8) })
    .default({ type: 'none', duration: 0.8 }),
  leadIn: z.number().min(0).default(1),
  tail: z.number().min(0).default(1),
  tint: z.string().optional(),
  characters: z.array(actor).default([]),
  props: z.array(prop).default([]),
  shots: z.array(shot).min(1),
  lines: z.array(line).default([]),
  sfx: z.array(sfx).default([]),
  titles: z.array(title).default([]),
})

export const projectSchema = z.strictObject({
  version: z.literal(1),
  project: z.strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/),
    title: z.string(),
    width: z.number().int().positive().default(1280),
    height: z.number().int().positive().default(720),
    fps: z.number().int().min(12).max(60).default(30),
    subtitles: z.boolean().default(true),
  }),
  cast: z.record(
    z.string(),
    z.strictObject({
      /** thư mục trong public/assets/characters; narrator thì bỏ trống */
      character: z.string().optional(),
      name: z.string(),
      voice: z.string(),
      color: z.string().default('#f2b705'),
    }),
  ),
  music: z.strictObject({ file: z.string(), volume: z.number().min(0).max(1).default(0.35) }).optional(),
  scenes: z.array(scene).min(1),
})

export type Project = z.output<typeof projectSchema>
export type ProjectInput = z.input<typeof projectSchema>
export type Scene = Project['scenes'][number]
export type Actor = Scene['characters'][number]
export type Action = Actor['actions'][number]
export type Shot = Scene['shots'][number]
export type TitleSpec = Scene['titles'][number]
export type TimeRef = z.output<typeof timeRef>

/** Sinh bởi scripts/build-audio.ts */
export const manifestSchema = z.strictObject({
  /** key = "<sceneId>:<lineIndex>" */
  lines: z.record(
    z.string(),
    z.strictObject({
      file: z.string(),
      duration: z.number().positive(),
      text: z.string(),
      voice: z.string(),
      /** biên độ 0..1, 30 mẫu/giây, dùng cho miệng */
      envelope: z.array(z.number()),
    }),
  ),
})
export type Manifest = z.output<typeof manifestSchema>

/** public/assets/characters/<id>/rig.json */
export const rigSchema = z.strictObject({
  /** khung bao cả nhân vật; chỉ có ở con vật / sinh vật, để căn máy quay, bóng và ảnh duyệt */
  bounds: z.strictObject({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).optional(),
  /** khung toạ độ của nhân vật; gốc (0,0) là điểm chân chạm đất */
  parts: z.array(
    z.strictObject({
      id: z.string(),
      /** file SVG; với mắt/miệng là các biến thể theo tên */
      file: z.string().optional(),
      variants: z.record(z.string(), z.string()).optional(),
      parent: z.string().nullable(),
      /** vị trí khớp trong hệ toạ độ của parent */
      attach: z.tuple([z.number(), z.number()]),
      /** điểm xoay trong ảnh */
      pivot: z.tuple([z.number(), z.number()]),
      size: z.tuple([z.number(), z.number()]),
      z: z.number(),
    }),
  ),
})
export type Rig = z.output<typeof rigSchema>

export type EnvLayer = {
  asset: string
  x: number
  y: number
  width: number
  height: number
  /** 0 = vô cực (trời), 1 = mặt phẳng nhân vật, >1 = tiền cảnh */
  depth: number
  sway?: number
  drift?: number
}
export type Environment = { layers: EnvLayer[]; leaves?: number }
