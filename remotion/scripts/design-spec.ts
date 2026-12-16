/**
 * "Bản thiết kế" nhân vật do Claude viết: chỉ là danh sách mảnh giấy (dữ liệu, không có code / SVG thô),
 * và chỉ chứa những mảnh đã được sửa. Mảnh không có trong đó vẫn do make-assets vẽ theo hình gốc.
 */
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { z } from 'zod'
import { PARTS, SECTIONS, type Field, type Part, type SectionKey, type Sections } from './character-specs'

const color = z.string().describe('màu hex dạng #rrggbb')
const xy = z.array(z.number()).describe('toạ độ nối tiếp: [x1, y1, x2, y2, ...]')

export const shape = z.discriminatedUnion('type', [
  z.object({ type: z.literal('polygon'), points: xy, fill: color, edge: z.boolean(), shadow: z.boolean() })
    .describe('mảnh giấy đa giác, ít nhất 3 điểm'),
  z.object({ type: z.literal('oval'), cx: z.number(), cy: z.number(), rx: z.number(), ry: z.number(), fill: color, edge: z.boolean(), shadow: z.boolean() })
    .describe('mảnh giấy hình bầu dục'),
  z.object({ type: z.literal('line'), points: xy, color, width: z.number(), smooth: z.boolean() })
    .describe('nét vẽ (hoa văn, nếp áo, mũi...); smooth = đường cong mượt qua các điểm'),
])
export type Shape = z.infer<typeof shape>

export type Design = {
  sections: Sections
  parts: Partial<Record<Part, Shape[]>>
  blind?: boolean
  browColor?: string
  legScale?: number
}

const partSchema: Record<Part, z.ZodType> = {
  body: z.array(shape),
  leg: z.array(shape),
  upperArm: z.array(shape),
  forearm: z.array(shape),
  head: z.array(shape),
  hat: z.array(shape).describe('mũ / tóc; rỗng nếu không có'),
  beard: z.array(shape).describe('râu; rỗng nếu không có'),
  handL: z.array(shape).describe('đồ cầm ở tay bên trái ảnh; rỗng nếu không có'),
  handR: z.array(shape).describe('đồ cầm ở tay bên phải ảnh; rỗng nếu không có'),
  glasses: z.array(shape).describe('kính hoặc đồ đeo trên mặt; rỗng nếu không có'),
  back: z.array(shape).describe('đồ đeo sau lưng; rỗng nếu không có'),
}
/** Những mảnh được phép trả về rỗng. */
const OPTIONAL: Part[] = ['hat', 'beard', 'handL', 'handR', 'glasses', 'back']
const fieldSchema: Record<Field, z.ZodType> = {
  blind: z.boolean().describe('true nếu nhân vật mù (mắt nhắm)'),
  browColor: color,
  legScale: z.number().describe('chiều dài chân, 0.5 (trẻ con) đến 1.1; bình thường là 1'),
}

export const partsOf = (keys: SectionKey[]) => [...new Set(keys.flatMap((k) => SECTIONS[k].parts as readonly Part[]))]
export const fieldsOf = (keys: SectionKey[]) => [...new Set(keys.flatMap((k) => SECTIONS[k].fields as readonly Field[]))]

/** Schema chỉ chứa các mảnh của những mục đã sửa, nên Claude không thể đổi phần khác. */
export const requestSchema = (keys: SectionKey[]) =>
  z.object({
    summary: z.string().describe('một câu tiếng Việt mô tả đã thay đổi gì'),
    ...Object.fromEntries(fieldsOf(keys).map((f) => [f, fieldSchema[f]])),
    ...Object.fromEntries(partsOf(keys).map((p) => [p, partSchema[p]])),
  })

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i
const MAX_SHAPES = 60
const MAX_COORDS = 160
type Range = [number, number]
const PART_RANGE: Range = [-500, 800]
const hex = (c: string) => (HEX.test(c) ? c : '#8a6a4a')

/** Giá trị được nhúng vào SVG nên phải kiểm tra lại, kể cả khi đúng schema. */
function cleanShape(s: Shape, [min, max]: Range): Shape[] {
  const clamp = (n: number) => Math.round(Math.max(min, Math.min(max, Number.isFinite(n) ? n : 0)) * 10) / 10
  if (s.type === 'oval')
    return [{ ...s, cx: clamp(s.cx), cy: clamp(s.cy), rx: Math.abs(clamp(s.rx)), ry: Math.abs(clamp(s.ry)), fill: hex(s.fill) }]
  const points = s.points.slice(0, MAX_COORDS).map(clamp)
  if (points.length % 2) points.pop()
  if (s.type === 'line')
    return points.length < 4 ? [] : [{ ...s, points, color: hex(s.color), width: Math.max(1, Math.min(40, s.width)) }]
  return points.length < 6 ? [] : [{ ...s, points, fill: hex(s.fill) }]
}

export const cleanShapes = (raw: unknown, range: Range = PART_RANGE, limit = MAX_SHAPES) =>
  z.array(shape).parse(raw).slice(0, limit).flatMap((s) => cleanShape(s, range))

/** Khung các mảnh của nhân vật người, gửi cho Claude khi vẽ. */
export const HUMAN_FRAMES = `Nhân vật ghép từ nhiều mảnh rời, mỗi mảnh vẽ trong khung riêng (gốc toạ độ ở góc trên trái, y hướng xuống).
Mỗi mảnh là danh sách hình, hình sau đè lên hình trước.

Các khung và điểm khớp (phải giữ để cử động không bị hở):
- body 220x240: thân áo, cổ ở (110,30), hông ở (110,220). Vai gắn tay ở (62,42) và (158,42). Người bình thường rộng khoảng x 20..200.
- leg 80x170: một chân, khớp hông ở (40,14), bàn chân chạm đáy y khoảng 165. Dùng chung cho hai chân.
- upperArm 80x130: cánh tay trên, khớp vai ở (40,18), khuỷu ở (40,100). Dùng chung hai tay.
- forearm 80x150: cẳng tay và bàn tay, khuỷu ở (40,14), bàn tay quanh (40,112). Dùng chung hai tay.
- head 220x230: đầu gồm cả tai, má, mũi; cổ ở (110,196). Mặt chiếm khoảng x 32..188, y 30..206.
- hat 220x110: mũ hoặc tóc, đặt lên đầu sao cho (x,y) của hat nằm tại (x, y-12) của head. Đường chân trán ở y khoảng 74 của hat.
- beard 140x110: râu, đỉnh giữa (70,14) nằm tại (110,164) của head.
Phụ kiện (mảnh riêng, để mảng rỗng nếu không có; đừng vẽ bàn tay vào đồ cầm):
- handL / handR 160x260: đồ cầm ở tay bên trái / bên phải ảnh khi nhìn thẳng. Chỗ nắm ở (80,90); đồ dài như gậy thì thẳng đứng qua chỗ nắm. Vị trí mặt đất được ghi trong yêu cầu.
- glasses 160x60: kính, đè lên mắt. Tâm hai mắt ở (45,30) và (115,30). Chỉ vẽ gọng bằng nét, không tô đặc tròng kính để còn thấy mắt.
- back 300x220: đồ sau lưng, nằm khuất sau thân. Thân chiếm khoảng x 60..240, vai y 42, hông y 220; phải lòi ra hai bên thân hoặc trên vai mới nhìn thấy, không được thấp hơn hông.

KHÔNG vẽ mắt, lông mày, miệng: chương trình tự thêm ở head (mắt quanh y=112, mày y=82, miệng y=172), nên chừa trống các vị trí đó và đừng để mũ che mắt.`

/** Đọc các mảnh và thông số có trong một object (trả lời của Claude hoặc file đã lưu). */
function cleanValues(values: Record<string, unknown>, parts: Record<string, unknown>): Omit<Design, 'sections'> {
  const out: Omit<Design, 'sections'> = { parts: {} }
  for (const part of PARTS) if (parts[part] !== undefined) out.parts[part] = cleanShapes(parts[part])
  if (typeof values.blind === 'boolean') out.blind = values.blind
  if (typeof values.browColor === 'string') out.browColor = hex(values.browColor)
  if (typeof values.legScale === 'number') out.legScale = Math.max(0.5, Math.min(1.1, values.legScale))
  return out
}

export function cleanResponse(raw: unknown, keys: SectionKey[]) {
  const data = requestSchema(keys).parse(raw) as Record<string, unknown>
  const result = cleanValues(data, data)
  const missing = partsOf(keys).filter((p) => !OPTIONAL.includes(p) && !result.parts[p]?.length)
  if (missing.length) throw new Error(`Bản thiết kế thiếu phần: ${missing.join(', ')}. Hãy thử lại.`)
  return { ...result, summary: String(data.summary) }
}

export const designPath = (id: string) => `public/assets/characters/${id}/design.json`

export const loadDesign = (id: string): Design | null => {
  if (!existsSync(designPath(id))) return null
  const raw = JSON.parse(readFileSync(designPath(id), 'utf8'))
  return { ...cleanValues(raw, raw.parts ?? {}), sections: raw.sections }
}

/** Không xoá hẳn: cất bản thiết kế cũ vào public/assets/design-backup/. */
export function backupDesign(id: string) {
  if (!existsSync(designPath(id))) return
  mkdirSync('public/assets/design-backup', { recursive: true })
  renameSync(designPath(id), `public/assets/design-backup/${id}-${Date.now()}.json`)
}
