/**
 * npm run design -- <dự án> --item=character-thay-mot.jpeg --sections='{"outfit":"Áo nâu chấm vàng"}'
 * Gửi các mục mô tả đã sửa cho Claude, chỉ vẽ lại mảnh của những mục đó rồi chụp ảnh duyệt.
 * Mặc định gọi qua Claude Code CLI (tính vào hạn mức gói); có ANTHROPIC_API_KEY thì gọi API (tính phí theo lượt).
 * Server truyền các mục qua biến môi trường DESIGN_SECTIONS.
 */
import type Anthropic from '@anthropic-ai/sdk'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { reviewDir } from './approval'
import { describe, lookOf, SECTION_KEYS, SECTIONS, withVariant } from './character-specs'
import { ask } from './ask'
import { backupDesign, cleanResponse, designPath, fieldsOf, HUMAN_FRAMES, loadDesign, partsOf, requestSchema, type Design } from './design-spec'
import { redraw } from './draw'
import { die, flag, jsonMode, loadProject, progress, projectId, readJson } from './lib'

const id = projectId()
const item = flag('item')
const match = item?.match(/^(character|environment|prop)-([A-Za-z0-9_-]+)\.jpeg$/)
if (!item || !match) die('Ảnh không hợp lệ')
const character = match[2]
const look = match[1] === 'character' ? lookOf(character) : undefined
// con vật, bối cảnh, đạo cụ do Claude tạo: vẽ lại cả hình theo mô tả mới
if (!look) {
  const wanted = JSON.parse(process.env.DESIGN_SECTIONS || '{}') as Partial<Record<string, string>>
  const description = wanted.shape?.trim()
  if (!description) die('Chưa sửa mô tả')
  progress(0.03, 'Đang gửi yêu cầu cho Claude...')
  await redraw(match[1] as 'character' | 'environment' | 'prop', character, description, (length) =>
    progress(Math.min(0.75, 0.1 + length / 30000), 'Claude đang vẽ...'),
  ).catch((e) => die(e.message))
  progress(0.8, 'Đang chụp ảnh duyệt...')
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/review.ts', id, '--stage=assets', `--item=${item}`], {
    stdio: ['ignore', jsonMode ? 'ignore' : 'inherit', 'inherit'],
  })
  progress(1, 'Đã vẽ lại theo mô tả mới')
  process.exit(0)
}

const variantsFile = 'public/assets/variants.json'
const variant = existsSync(variantsFile) ? ((readJson(variantsFile) as Record<string, number>)[`character-${character}`] ?? 0) : 0
const previous = loadDesign(character)
const current = { ...describe(withVariant(look, variant)), ...previous?.sections }

const input = process.env.DESIGN_SECTIONS ?? process.argv.find((a) => a.startsWith('--sections='))?.slice(11)
const wanted: Partial<Record<string, string>> = input ? JSON.parse(input) : {}
const changed = SECTION_KEYS.filter((k) => wanted[k]?.trim() && wanted[k]!.trim() !== current[k])
if (!changed.length) die('Chưa sửa mục mô tả nào')
const next = { ...current, ...Object.fromEntries(changed.map((k) => [k, wanted[k]!.trim()])) }

const MODEL = process.env.DESIGN_MODEL || 'claude-opus-5-5'

const SYSTEM = `Bạn thiết kế nhân vật con rối giấy cắt cho một video hoạt hình Việt Nam.
${HUMAN_FRAMES}

Phong cách: đa giác ít đỉnh như cắt bằng kéo (chương trình tự làm viền gồ ghề, đốm màu nước và bóng đổ), màu đất ấm, trang phục dân gian Việt Nam. Mảnh chính dùng edge và shadow = true; chi tiết nhỏ hoặc hoa văn đặt false. Hoa văn phải nằm gọn trong mảnh nền của nó.

Chỉ trả về các mảnh có trong schema: đó là những mảnh cần vẽ lại, các mảnh khác chương trình giữ nguyên.
Trong những mảnh đó, chỉ đổi đúng phần khác nhau giữa mô tả cũ và mô tả mới; còn lại giữ đúng hình dáng, màu và hoa văn của hình hiện tại (dựa vào ảnh và SVG được gửi kèm).`

const project = loadProject(id)
const name = Object.values(project.cast).find((m) => m.character === character)?.name ?? character
const picture = `${reviewDir(id, 'assets')}/${item}`
const FILES = {
  body: 'body', leg: 'leg', upperArm: 'upper-arm', forearm: 'forearm', head: 'head', hat: 'hat', beard: 'beard',
  handL: 'hand-left', handR: 'hand-right', glasses: 'glasses', back: 'back',
}
// bàn tay cách mặt đất (chiều dài chân - 6) điểm, cộng vị trí chỗ nắm trong khung đồ cầm
const ground = 90 + Math.round(150 * (previous?.legScale ?? look.height ?? 1)) - 6

/** SVG hiện tại, bỏ bóng đổ và đốm màu cho gọn. */
const outline = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/<clipPath[\s\S]*?<\/clipPath><g clip-path="[^"]*">[\s\S]*?<\/g>/g, '')
    .replace(/<path d="[^"]*" fill="#2b170a" opacity="\.22"[^>]*\/>/g, '')
    .replace(/(\d+)\.\d/g, '$1')

const content: Anthropic.Beta.BetaContentBlockParam[] = []
if (existsSync(picture))
  content.push(
    { type: 'text', text: 'Hình hiện tại của nhân vật (4 biểu cảm):' },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: readFileSync(picture).toString('base64') } },
  )
for (const part of partsOf(changed)) {
  const file = `public/assets/characters/${character}/${FILES[part]}.svg`
  if (existsSync(file)) content.push({ type: 'text', text: `SVG hiện tại của mảnh ${part}:\n${outline(file)}` })
}
const old = fieldsOf(changed).flatMap((f) => (previous?.[f] === undefined ? [] : [`${f}: ${previous[f]}`]))
content.push({
  type: 'text',
  text: [
    `Nhân vật: ${name}`,
    `Mô tả hiện tại:\n${SECTION_KEYS.map((k) => `- ${SECTIONS[k].label}: ${current[k]}`).join('\n')}`,
    `Các mục đã được sửa:\n${changed.map((k) => `- ${SECTIONS[k].label}: ${next[k]}`).join('\n')}`,
    ...old,
    ...(changed.includes('accessory') ? [`Mặt đất trong khung handL / handR ở y = ${ground}.`] : []),
  ].join('\n\n'),
})

progress(0.03, 'Đang gửi yêu cầu cho Claude...')

let shown = 0
const onText = (length: number) => {
  if (length - shown <= 500) return
  shown = length
  progress(Math.min(0.75, 0.15 + length / 20000), 'Claude đang vẽ...')
}

const { raw, note } = await ask({ model: MODEL, system: SYSTEM, content, schema: requestSchema(changed), onText }).catch((e) =>
  die(e.message),
)
const { summary, ...drawn } = cleanResponse(raw, changed)
const design: Design = { ...previous, ...drawn, sections: next, parts: { ...previous?.parts, ...drawn.parts } }

backupDesign(character)
writeFileSync(designPath(character), JSON.stringify(design, null, 1) + '\n')

progress(0.8, `${summary.replace(/\.+$/, '')}${note}. Đang chụp ảnh duyệt...`)

const run = (script: string, ...args: string[]) =>
  execFileSync(process.execPath, ['--import', 'tsx', `scripts/${script}.ts`, ...args], {
    stdio: ['ignore', jsonMode ? 'ignore' : 'inherit', 'inherit'],
  })
run('make-assets', `--only=character-${character}`)
run('review', id, '--stage=assets', `--item=${item}`)
progress(1, summary)
