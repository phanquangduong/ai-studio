/**
 * Dữ liệu hình Claude vẽ cho con vật, bối cảnh và đạo cụ: chỉ là danh sách mảnh giấy.
 * make-assets.ts dựng thành SVG cùng chất liệu với các hình có sẵn.
 */
import { existsSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import { cleanShapes, shape, type Shape } from './design-spec'

export const CREATURE_PARTS = [
  'body', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'tail', 'hat', 'beard', 'back',
] as const
export type CreaturePart = (typeof CREATURE_PARTS)[number]

export const LAYERS = ['sky', 'far', 'near', 'ground', 'front'] as const
export type Layer = (typeof LAYERS)[number]
export const DEPTH: Record<Layer, number> = { sky: 0.05, far: 0.25, near: 0.55, ground: 1, front: 1.35 }
/** Mỗi lớp bối cảnh là một khung rộng hơn màn hình, toạ độ trùng toạ độ màn hình 1920x1080. */
export const CANVAS = { x: -340, y: -110, width: 2600, height: 1300 }

const point = z.object({ x: z.number(), y: z.number() })

export const creatureSchema = z.object({
  parts: z.array(
    z.object({
      id: z.enum(CREATURE_PARTS),
      pivot: point.describe('khớp xoay của mảnh, cùng hệ toạ độ với hình'),
      z: z.number().describe('thứ tự chồng, số lớn nằm trên'),
      shapes: z.array(shape),
    }),
  ),
  eyes: z.array(point).describe('tâm từng mắt nhìn thấy (1 hoặc 2)'),
  eyeSize: z.number().describe('bán kính mắt, thường 8..22'),
  mouth: z.object({ x: z.number(), y: z.number(), width: z.number().describe('bề ngang miệng, thường 20..80') }),
})
export type Creature = z.infer<typeof creatureSchema>

export const environmentSchema = z.object({
  sky: z.array(shape).describe('trời hoặc nền xa nhất, phải phủ kín cả khung'),
  far: z.array(shape).describe('cảnh xa; rỗng nếu không cần'),
  near: z.array(shape).describe('cảnh giữa ngay sau nhân vật; rỗng nếu không cần'),
  ground: z.array(shape).describe('mặt đất / sàn nơi nhân vật đứng'),
  front: z.array(shape).describe('tiền cảnh ở hai góc dưới; rỗng nếu không cần'),
})
export type EnvironmentDrawing = z.infer<typeof environmentSchema>

export const propSchema = z.object({
  shapes: z.array(shape),
  sway: z.boolean().describe('true nếu vật đung đưa nhẹ theo gió (cây, cờ, hoa)'),
})
export type PropDrawing = z.infer<typeof propSchema>

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : 0))
const FIGURE: [number, number] = [-1000, 1000]
const SCREEN: [number, number] = [-400, 2300]

export function cleanCreature(raw: unknown): Creature {
  const data = creatureSchema.parse(raw)
  const parts = [...new Map(data.parts.map((p) => [p.id, p])).values()]
    .map((p) => ({ ...p, z: clamp(p.z, -20, 40), shapes: cleanShapes(p.shapes, FIGURE) }))
    .map((p) => ({ ...p, pivot: { x: clamp(p.pivot.x, ...FIGURE), y: clamp(p.pivot.y, ...FIGURE) } }))
    .filter((p) => p.shapes.length)
  if (!parts.some((p) => p.id === 'body')) throw new Error('Hình vẽ thiếu phần thân. Hãy thử lại.')
  const at = (p: { x: number; y: number }) => ({ x: clamp(p.x, ...FIGURE), y: clamp(p.y, ...FIGURE) })
  return {
    parts,
    eyes: data.eyes.slice(0, 2).map(at),
    eyeSize: clamp(data.eyeSize, 4, 40),
    mouth: { ...at(data.mouth), width: clamp(data.mouth.width, 10, 160) },
  }
}

export function cleanEnvironment(raw: unknown): EnvironmentDrawing {
  const data = environmentSchema.parse(raw)
  const out = Object.fromEntries(LAYERS.map((l) => [l, cleanShapes(data[l], SCREEN, 120)])) as EnvironmentDrawing
  if (!out.sky.length || !out.ground.length) throw new Error('Bối cảnh thiếu trời hoặc mặt đất. Hãy thử lại.')
  return out
}

export function cleanProp(raw: unknown): PropDrawing {
  const data = propSchema.parse(raw)
  const shapes = cleanShapes(data.shapes, FIGURE, 120)
  if (!shapes.length) throw new Error('Đạo cụ chưa có hình. Hãy thử lại.')
  return { shapes, sway: data.sway }
}

/** Khung bao các hình, chừa lề cho viền giấy và bóng đổ. */
export function bounds(shapes: Shape[]) {
  const xs: number[] = []
  const ys: number[] = []
  for (const s of shapes) {
    if (s.type === 'oval') {
      xs.push(s.cx - s.rx, s.cx + s.rx)
      ys.push(s.cy - s.ry, s.cy + s.ry)
      continue
    }
    const pad = s.type === 'line' ? s.width / 2 : 0
    s.points.forEach((v, i) => (i % 2 ? ys : xs).push(v - pad, v + pad))
  }
  const x = Math.floor(Math.min(...xs) - 12)
  const y = Math.floor(Math.min(...ys) - 12)
  return { x, y, w: Math.ceil(Math.max(...xs) + 14) - x, h: Math.ceil(Math.max(...ys) + 16) - y }
}

export const creatureFile = (id: string) => `public/assets/characters/${id}/creature.json`
export const environmentFile = (id: string) => `public/assets/env/${id}/drawing.json`
export const propFile = (id: string) => `public/assets/props/${id}/drawing.json`
export const readDrawing = <T,>(file: string): T | null => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null)
