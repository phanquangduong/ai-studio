/** Nhờ Claude vẽ hình mới cho kho chung, hoặc vẽ lại theo mô tả đã sửa. Mỗi hình một lượt gọi. */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { z } from 'zod'
import { ask } from './ask'
import { SECTION_KEYS, SECTIONS, type Look } from './character-specs'
import { cleanResponse, designPath, HUMAN_FRAMES, requestSchema, type Design } from './design-spec'
import {
  bounds, CANVAS, cleanCreature, cleanEnvironment, cleanProp, creatureFile, creatureSchema, DEPTH,
  environmentFile, environmentSchema, LAYERS, propFile, propSchema, readDrawing,
  type EnvironmentDrawing, type PropDrawing,
} from './drawing'
import { jsonMode } from './lib'
import { register, registry, type AssetType } from './library-lib'

const MODEL = process.env.DESIGN_MODEL || process.env.STORY_MODEL || 'claude-opus-5-5'

const STYLE = `Phong cách: đa giác ít đỉnh như cắt bằng kéo (chương trình tự làm viền gồ ghề, đốm màu nước và bóng đổ), màu đất ấm.
Mảnh chính dùng edge và shadow = true; chi tiết nhỏ hoặc hoa văn đặt false.`

const intro = 'Bạn là hoạ sĩ thiết kế hình giấy cắt cho một video hoạt hình tiếng Việt. Vẽ đúng như mô tả, nhận ra được ngay.'

const HUMAN = `${intro}
${HUMAN_FRAMES}

Trang phục, tuổi, giới tính, kiểu tóc đúng theo mô tả (tóc vẽ ở mảnh hat). Trẻ con thì legScale khoảng 0.55.
${STYLE}`

const CREATURE = `${intro}
Đây là con vật hoặc sinh vật, ghép từ nhiều mảnh cử động riêng.
MỌI mảnh vẽ trong CÙNG MỘT hệ toạ độ: gốc (0,0) là điểm trên mặt đất ngay giữa thân, x tăng sang phải, y tăng xuống dưới (nên thân nằm ở y âm, chân chạm đất ở y = 0).
Nhìn nghiêng, đầu quay sang PHẢI.
Cỡ tham khảo (chiều cao): người lớn 520; trâu, bò, ngựa 400; hổ, sói 300; chó 240; thỏ, rùa, gà 170; chuột, chim nhỏ 110; voi 600.
Mảnh được dùng: body (bắt buộc), head, legL và legR (chân sau, hoặc hai chân của chim), armL và armR (chân trước, hoặc cánh), foreL/foreR (đoạn dưới, nếu cần), tail, hat (đồ đội đầu), beard (râu, bờm cổ), back (mai, vật trên lưng).
Mỗi mảnh có pivot là khớp nối (cổ, vai, hông, gốc đuôi) nằm trong vùng chồng lên mảnh cha, để khi xoay không hở. z: chân và cánh phía xa nhỏ hơn thân, phía gần lớn hơn thân.
KHÔNG vẽ mắt và miệng: chỉ cho toạ độ, chương trình tự thêm để chớp mắt và nhép miệng. Chỗ đó trên đầu phải trống, màu đủ sáng.
${STYLE}`

const ENVIRONMENT = `${intro}
Vẽ một bối cảnh gồm các lớp từ xa đến gần (để máy quay trượt tạo chiều sâu). Toạ độ là toạ độ màn hình 1920x1080, y tăng xuống dưới.
Mỗi lớp được phép vẽ rộng ra ngoài màn hình: x từ ${CANVAS.x} đến ${CANVAS.x + CANVAS.width}, y từ ${CANVAS.y} đến ${CANVAS.y + CANVAS.height}. sky, far, near, ground phải phủ hết bề ngang đó.
Nhân vật đứng với chân ở y = 960, cao tới khoảng 520: mặt đất (ground) bắt đầu từ y khoảng 760 xuống hết đáy; giữa khung đừng có vật che ngang tầm nhân vật. Trong nhà thì sky là tường, ground là sàn.
front chỉ gồm vài vật nhỏ ở hai góc dưới (y > 860), không che nhân vật. Để trống khoảng 200 điểm dưới cùng cho phụ đề đọc được thì càng tốt.
Mảnh nền lớn đặt edge = false, shadow = false.
${STYLE}`

const PROP = `${intro}
Vẽ một đạo cụ (đồ vật đứng yên). Gốc (0,0) là điểm giữa đáy vật trên mặt đất, x tăng sang phải, y tăng xuống dưới (vật nằm ở y âm).
Cỡ tham khảo (chiều cao): người lớn 520; cái rổ 110; cái bàn 220; cây to 620; ngôi nhà nhỏ 500. Bề ngang không quá 900.
${STYLE}`

const color = z.string().describe('màu hex #rrggbb')
/** người: toàn bộ mảnh, màu chính (để hiện bảng màu) và mô tả từng phần (để sửa về sau) */
const humanSchema = z.object({
  ...requestSchema(SECTION_KEYS).shape,
  colors: z.object({ robe: color, trim: color, pants: color, skin: color, hair: color, beard: z.string().describe('rỗng nếu không có râu') }),
  sections: z.object(Object.fromEntries(SECTION_KEYS.map((k) => [k, z.string().describe(`mô tả ${SECTIONS[k].label.toLowerCase()} đã vẽ, tiếng Việt`)]))),
})

type OnText = (length: number) => void

export type RefImage = { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }

const REF_NOTE = 'Kèm theo là ảnh tham chiếu do người dùng cung cấp. Dùng ảnh nào khớp với hình đang vẽ (khuôn mặt, trang phục, màu sắc, bố cục) làm mẫu rồi vẽ lại theo phong cách giấy cắt; ảnh không liên quan thì bỏ qua. Không sao chép nguyên ảnh.'

async function request(system: string, text: string, schema: z.ZodObject, onText: OnText, images: RefImage[] = []) {
  const content = images.length
    ? [...images, { type: 'text', text: `${REF_NOTE}\n\n${text}` }]
    : [{ type: 'text', text }]
  return (await ask({ model: MODEL, system, content: content as never, schema, onText })).raw
}

const json = (file: string, value: unknown) => {
  mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true })
  writeFileSync(file, JSON.stringify(value) + '\n')
}

/** Cất bản cũ trước khi ghi đè. */
function backup(file: string, id: string) {
  if (!existsSync(file)) return
  mkdirSync('public/assets/design-backup', { recursive: true })
  copyFileSync(file, `public/assets/design-backup/${id}-${Date.now()}.json`)
}

const render = (group: string) =>
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/make-assets.ts', `--only=${group}`], {
    stdio: ['ignore', jsonMode ? 'ignore' : 'inherit', 'inherit'],
  })

type Target = { id: string; name: string; description: string; images?: RefImage[] }

export async function drawHuman({ id, name, description, images }: Target, onText: OnText) {
  const raw = await request(HUMAN, `Vẽ toàn bộ nhân vật "${name}": ${description}\nMặt đất trong khung handL / handR ở y = 234.`, humanSchema, onText, images)
  const { summary: _, ...drawn } = cleanResponse(raw, SECTION_KEYS)
  const { colors, sections } = humanSchema.pick({ colors: true, sections: true }).parse(raw)
  const hex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : fallback)
  const look: Look = {
    robe: hex(colors.robe, '#7c4a2d'), trim: hex(colors.trim, '#c9932b'), pants: hex(colors.pants, '#3f342c'),
    skin: hex(colors.skin, '#e9b98a'), hair: hex(colors.hair, '#2e2119'), hat: 'tuft',
    ...(drawn.parts.beard?.length && { beard: hex(colors.beard, '#3a2a20') }),
    blind: !!drawn.blind,
    height: drawn.legScale ?? 1,
  }
  json(`public/assets/characters/${id}/look.json`, look)
  json(designPath(id), { ...drawn, sections: sections as Design['sections'] })
  register('character', id, { name, kind: 'human', description })
  render(`character-${id}`)
}

export async function drawCreature({ id, name, description, images }: Target, onText: OnText, current?: string) {
  const text = `Vẽ "${name}": ${description}${current ? `\n\nHình hiện tại, giữ nguyên những gì mô tả không đổi:\n${current}` : ''}`
  const drawing = cleanCreature(await request(CREATURE, text, creatureSchema, onText, images))
  backup(creatureFile(id), id)
  json(creatureFile(id), drawing)
  register('character', id, { name, kind: 'creature', description })
  render(`character-${id}`)
}

export async function drawEnvironment({ id, name, description, images }: Target, onText: OnText, current?: EnvironmentDrawing) {
  const text = `Vẽ bối cảnh "${name}": ${description}${current ? `\n\nHình hiện tại, giữ nguyên những gì mô tả không đổi:\n${JSON.stringify(current)}` : ''}`
  const drawing = cleanEnvironment(await request(ENVIRONMENT, text, environmentSchema, onText, images))
  backup(environmentFile(id), id)
  json(environmentFile(id), drawing)
  register('environment', id, {
    name, description,
    layers: LAYERS.filter((l) => drawing[l].length).map((l) => ({ asset: `assets/env/${id}/${l}.svg`, ...CANVAS, depth: DEPTH[l] })),
  })
  render(`environment-${id}`)
}

export async function drawProp({ id, name, description, images }: Target, onText: OnText, current?: PropDrawing) {
  const text = `Vẽ đạo cụ "${name}": ${description}${current ? `\n\nHình hiện tại, giữ nguyên những gì mô tả không đổi:\n${JSON.stringify(current)}` : ''}`
  const drawing = cleanProp(await request(PROP, text, propSchema, onText, images))
  const box = bounds(drawing.shapes)
  backup(propFile(id), id)
  json(propFile(id), drawing)
  register('prop', id, {
    name, description, file: `assets/props/${id}/prop.svg`,
    x: box.x, y: box.y, width: box.w, height: box.h, sway: drawing.sway,
  })
  render(`prop-${id}`)
}

/** Vẽ lại một hình Claude đã tạo, theo mô tả mới. */
export async function redraw(type: AssetType, id: string, description: string, onText: OnText) {
  const data = registry()
  if (type === 'environment') {
    const entry = data.environments[id]
    if (!entry) throw new Error('Bối cảnh có sẵn chỉ đổi được mẫu và màu')
    return drawEnvironment({ id, name: entry.name, description }, onText, readDrawing<EnvironmentDrawing>(environmentFile(id)) ?? undefined)
  }
  if (type === 'prop') {
    const entry = data.props[id]
    if (!entry) throw new Error('Đạo cụ có sẵn chỉ đổi được mẫu và màu')
    return drawProp({ id, name: entry.name, description }, onText, readDrawing<PropDrawing>(propFile(id)) ?? undefined)
  }
  const entry = data.characters[id]
  if (entry?.kind !== 'creature') throw new Error('Nhân vật này chưa có mô tả gốc')
  const current = readDrawing(creatureFile(id))
  return drawCreature({ id, name: entry.name, description }, onText, current ? JSON.stringify(current) : undefined)
}
