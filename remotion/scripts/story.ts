/**
 * Ý tưởng → danh sách hình (chờ duyệt) → kịch bản → storyboard. Dữ liệu ở projects/<id>/story.json.
 * npm run story -- <id> --step=create|replan|assets|revise|save|approve-script|build|approve-storyboard|status
 * Dữ liệu vào là JSON trong biến môi trường STORY_INPUT.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { checkReferences } from '../src/engine/validate'
import { projectSchema, rigSchema } from '../src/schema'
import { ask } from './ask'
import { textBoard } from './board'
import { drawCreature, drawEnvironment, drawHuman, drawProp, type RefImage } from './draw'
import { die, flag, progress, readJson } from './lib'
import { findItem, listLibrary, newId, registry, type LibraryItem } from './library-lib'
import {
  assemble, cleanPlan, cleanScript, NARRATOR, PAPER, planSchema, propsOf, scriptSchema, settingsOf, stagingSchema,
  type Element, type Plan, type Script,
} from './story-spec'
import { renderThumbs, thumbFile } from './thumbs'

type Voice = { id: string; label: string; group?: string }
type Story = {
  /** refs: tên file ảnh tham chiếu trong projects/<id>/refs/ */
  input: { idea: string; seconds: number; audience: string; refs?: string[] }
  voices: Voice[]
  title: string
  plan: Plan
  /** null khi danh sách hình chưa được duyệt */
  script: Script | null
  /** vân tay của kịch bản đã duyệt */
  approved: string | null
  /** vân tay kịch bản đã dùng để dựng project.json */
  built: string | null
  /** vân tay project.json đã duyệt storyboard */
  boardApproved: string | null
}

const MODEL = process.env.STORY_MODEL || process.env.DESIGN_MODEL || 'claude-opus-5-5'
const id = process.argv.slice(2).find((a) => !a.startsWith('--'))
if (!id || !/^[a-z0-9-]+$/.test(id)) die('Cần mã dự án (chữ thường, số, gạch ngang)')
const step = flag('step')
// server gửi qua stdin (biến môi trường của Windows chỉ chứa được khoảng 32.000 ký tự); CLI vẫn dùng STORY_INPUT
const input = JSON.parse((process.env.STORY_STDIN ? readFileSync(0, 'utf8') : process.env.STORY_INPUT) || '{}')

const dir = `projects/${id}`
const storyFile = `${dir}/story.json`
const projectFile = `${dir}/project.json`
const MEDIA = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' } as Record<string, string>

/** Lưu ảnh tham chiếu người dùng gửi kèm ý tưởng; trả về tên file. */
function saveRefs(images: unknown): string[] {
  const list = Array.isArray(images) ? images.slice(0, 4) : []
  const names: string[] = []
  for (const [n, raw] of list.entries()) {
    const { type, data } = raw as { type?: string; data?: string }
    const ext = Object.keys(MEDIA).find((k) => MEDIA[k] === type)
    if (!ext || !data) continue
    mkdirSync(`${dir}/refs`, { recursive: true })
    const name = `ref-${n + 1}${ext}`
    writeFileSync(`${dir}/refs/${name}`, Buffer.from(data, 'base64'))
    names.push(name)
  }
  return names
}

/** Đọc lại ảnh tham chiếu thành khối ảnh gửi cho Claude. */
const refImages = (refs: string[] = []): RefImage[] =>
  refs.flatMap((name) => {
    const file = `${dir}/refs/${name}`
    const media_type = MEDIA[extname(name)]
    return media_type && existsSync(file)
      ? [{ type: 'image' as const, source: { type: 'base64' as const, media_type, data: readFileSync(file).toString('base64') } }]
      : []
  })
const hash = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 16)
const scriptHash = (s: Story) => hash(JSON.stringify(s.script))
const projectHash = () => (existsSync(projectFile) ? hash(readFileSync(projectFile, 'utf8')) : '')
const save = (story: Story) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(storyFile, JSON.stringify(story, null, 2) + '\n')
}
const load = (): Story => {
  if (!existsSync(storyFile)) die('Dự án này chưa có kịch bản')
  const story = readJson(storyFile) as Story
  if (!story.plan) die('Dự án này tạo bằng bản cũ, chưa có danh sách nhân vật. Hãy tạo dự án mới.')
  return story
}
const withScript = (story: Story) => story.script ?? die('Chưa có kịch bản. Hãy duyệt danh sách nhân vật trước.')

/** báo tiến độ trong khoảng [from, to] theo số chữ Claude đã viết */
function writing(message: string, from: number, to: number, size: number) {
  let shown = 0
  progress(from, message)
  return (length: number) => {
    if (length - shown <= 400) return
    shown = length
    progress(from + (to - from) * Math.min(0.95, length / size), message)
  }
}

async function voiceList(): Promise<Voice[]> {
  const url = process.env.TTS_URL ?? 'http://localhost:8000'
  const res = await fetch(`${url}/api/voices`).catch(() => die(`Không gọi được TTS server ở ${url}`))
  const { voices } = (await res.json()) as { voices: (Voice & { engine: string; custom: boolean })[] }
  return voices.filter((v) => v.engine === 'vieneu').map((v) => ({ id: v.id, label: v.label, group: v.group }))
}

const listOf = (items: LibraryItem[]) => items.map((i) => `- ${i.id} [${i.type}${i.kind ? `, ${i.kind}` : ''}] ${i.name}: ${i.description}`).join('\n')

/** Claude liệt kê đúng những gì truyện cần, chỉ ra hình nào trong kho dùng lại được. */
async function makePlan(idea: Story['input'], request: string) {
  const library = listLibrary().filter((i) => i.id !== PAPER)
  const system = `Bạn chuẩn bị hình cho một video hoạt hình 2D tiếng Việt, thường là video kể chuyện lịch sử (ví dụ cung đình, nhân vật, sự kiện có thật), người kể dẫn dắt.
Đọc chủ đề / nội dung và liệt kê ĐÚNG những gì video cần: mọi nhân vật có mặt (người, con vật, sinh vật, đồ vật biết nói), các bối cảnh, và đạo cụ quan trọng.
Với nội dung lịch sử: mô tả nhân vật theo đúng thời đại, vai vế, trang phục, địa vị; nhân vật cùng nhóm (cung nữ, lính, quan...) tách thành các mục khác nhau chỉ khi vai trò khác nhau, và nêu rõ cách phân biệt (màu áo, mũ, tóc). Bối cảnh phải đúng thời đại và nơi chốn.
Tuyệt đối không thay nhân vật, con vật hay địa điểm bằng thứ khác cho tiện. Người kể chuyện không phải nhân vật.
Thứ gì biết nói hoặc cử động là character; đồ vật đứng yên là prop. Phông giấy cho mở đầu / kết đã có sẵn, đừng liệt kê.
Chỉ liệt kê đạo cụ truyện thực sự cần, mỗi loại một mục.
similar: chỉ điền khi một hình trong kho thật sự dùng thay được (cùng loài, cùng kiểu người, cùng kiểu nơi chốn); khác loài thì để rỗng.
Kho hình hiện có:
${listOf(library)}`
  const onText = writing('Claude đang đọc truyện...', 0.05, 0.6, 4000)
  const images = refImages(idea.refs)
  const text = images.length ? `Kèm theo ${images.length} ảnh minh họa do người dùng cung cấp: dùng chúng để hiểu đúng ngoại hình nhân vật và bối cảnh khi mô tả từng mục.\n\n${request}` : request
  const content = [...images, { type: 'text', text }] as never
  const { raw, note } = await ask({ model: MODEL, system, content, schema: planSchema, onText })
  const result = cleanPlan(raw, library)
  progress(0.65, 'Đang chụp ảnh các hình trong kho...')
  await renderThumbs(listLibrary(), (done, total) => progress(0.65 + (0.33 * done) / total, 'Đang chụp ảnh các hình trong kho...'))
  return { ...result, note }
}

const ideaText = (i: Story['input']) => `Chủ đề / nội dung: ${i.idea}${i.audience ? `\nKhán giả: ${i.audience}` : ''}`

async function writeScript(story: Story, request: string, from: number) {
  const characters = story.plan.elements.filter((e) => e.type === 'character')
  const settings = settingsOf(story.plan)
  const props = propsOf(story.plan)
  const describe = (type: 'environment' | 'prop', ids: string[]) =>
    ids.map((a) => `- ${a}: ${findItem(type, a)?.name ?? a}`).join('\n') || '(không có)'
  const system = `Bạn viết kịch bản video hoạt hình 2D tiếng Việt, thường là kể chuyện lịch sử.
Phong cách: người kể ("${NARRATOR}") dẫn dắt gần như toàn bộ, nhân vật chỉ nói ở những khoảnh khắc then chốt. Mở bằng một tình huống gây tò mò, sau đó kể theo mạch thời gian hoặc hồi tưởng. Dữ kiện lịch sử (năm, tên, chức vụ, địa danh) phải chính xác theo nguồn quen thuộc; không chắc thì nói chung chung hoặc ghi vào "note", đừng bịa.
Khi đổi mốc thời gian hoặc địa điểm, điền "label" ngắn viết HOA ở cảnh đó ("4 GIỜ SÁNG", "12 NĂM TRƯỚC", "NĂM 1718", "NỘI VỤ PHỦ"); cảnh khác để rỗng.
Nhân vật (dùng đúng key, giữ đúng tên và loài như trong đề bài):
${characters.map((c) => `- ${c.key}: ${c.name} — ${c.description}`).join('\n')}
Bối cảnh (setting) dùng được:
${describe('environment', settings)}
("paper" là phông giấy trơn cho mở đầu / kết)
Đạo cụ (props) dùng được:
${describe('prop', props)}
Nếu yêu cầu cần thêm nhân vật hay nơi chốn chưa có trong danh sách, đừng thay bằng thứ khác: ghi rõ trong "note".
Lời thoại ngắn, tự nhiên, dễ đọc thành tiếng; mỗi câu dưới 25 từ. Video dài khoảng ${story.input.seconds} giây, tức khoảng ${Math.round(story.input.seconds * 2.3)} từ lời thoại.
Mỗi cảnh một ý. Người kể dùng speaker "${NARRATOR}". Giọng phải chọn đúng id trong danh sách, mỗi nhân vật một giọng hợp giới tính, tuổi và tính cách.
Giọng có sẵn:
${story.voices.map((v) => `- ${v.id}: ${v.label}`).join('\n')}`
  const onText = writing('Claude đang viết kịch bản...', from, 0.97, 9000)
  const schema = scriptSchema(characters.map((c) => c.key), settings, props)
  const { raw, note } = await ask({ model: MODEL, system, content: [{ type: 'text', text: request }], schema, onText })
  const ids = new Set(story.voices.map((v) => v.id))
  const voice = (v: string) => (ids.has(v) ? v : story.voices[0].id)
  const script = cleanScript(raw, story.plan, story.voices[0].id)
  script.narratorVoice = voice(script.narratorVoice)
  script.characters = script.characters.map((c) => ({ ...c, voice: voice(c.voice) }))
  return { script, note }
}

/** Đã duyệt danh sách: vẽ các hình mới vào kho, rồi viết kịch bản. */
async function prepare(story: Story) {
  const choices = (input.choices ?? {}) as Record<string, string>
  const descriptions = (input.descriptions ?? {}) as Record<string, string>
  const elements: Element[] = story.plan.elements.map((e) => ({ ...e, description: descriptions[e.key]?.trim() || e.description }))
  story.plan.elements = elements

  const library = listLibrary()
  for (const e of elements) {
    const choice = choices[e.key]
    if (!choice) die(`Chưa chọn cho "${e.name}"`)
    if (choice !== 'new' && !library.some((i) => i.type === e.type && i.id === choice)) die(`Hình chọn cho "${e.name}" không hợp lệ`)
    e.asset = choice === 'new' ? e.created : choice
  }

  const todo = elements.filter((e) => !e.asset)
  const share = 0.7 / Math.max(1, todo.length)
  for (const [n, e] of todo.entries()) {
    const target = { id: newId(e.name), name: e.name, description: e.description, images: refImages(story.input.refs) }
    const onText = writing(`Claude đang vẽ ${e.name} (${n + 1}/${todo.length})...`, 0.02 + n * share, 0.02 + (n + 1) * share, 14000)
    const draw = e.type === 'environment' ? drawEnvironment : e.type === 'prop' ? drawProp : e.kind === 'creature' ? drawCreature : drawHuman
    await draw(target, onText)
    e.asset = e.created = target.id
    save(story) // lỗi giữa chừng thì lần sau không vẽ lại hình đã xong
  }
  save(story)

  const { script, note } = await writeScript(story, ideaText(story.input), 0.72)
  save({ ...story, script })
  progress(0.98, 'Đang chụp ảnh hình mới...')
  await renderThumbs(listLibrary())
  progress(1, `Đã ${todo.length ? `vẽ ${todo.length} hình mới và ` : ''}viết xong kịch bản${note}`)
}

/** khung bao của con vật; người không có */
const boundsOf = (asset: string) => rigSchema.parse(readJson(`public/assets/characters/${asset}/rig.json`)).bounds

/** Người / con vật, cỡ nào, để đạo diễn đặt chỗ đứng và chọn cử động. */
function actorNote(asset: string) {
  const bounds = boundsOf(asset)
  return bounds ? `con vật, cao khoảng ${-bounds.y}, rộng khoảng ${bounds.w}` : 'người, cao khoảng 520'
}

/** Dàn cảnh và ghép project.json. */
async function build(story: Story, note: string) {
  const script = withScript(story)
  if (story.approved !== scriptHash(story)) die('Cần duyệt kịch bản trước')
  const entries = registry()
  const props = [...new Set(script.scenes.flatMap((s) => s.props))]
  const system = `Bạn là đạo diễn hoạt hình: dàn cảnh cho kịch bản đã duyệt. Trả về đúng ${script.scenes.length} cảnh, theo đúng thứ tự.
Khung hình 1920x1080, nhân vật đứng ngang hàng trên mặt đất. Người nói chuyện với nhau thì quay mặt vào nhau (bên trái quay right, bên phải quay left).
Đổi góc máy khi đổi người nói; không zoom liên tục; mở cảnh thường dùng staticWide hoặc parallax.
Hành động gắn với câu thoại (line, từ 0). Thở, chớp mắt, nhép miệng và bước đi đã tự động, không cần thêm.
Con vật chỉ dùng cử động hợp với nó (nod, shakeHead, happy, sad, surprised, jump, bounce, scared, fall, turnAround); không dùng tay như người.
Nhân vật (đứng cách nhau đủ rộng để không chồng lên nhau):
${script.characters.map((c) => `- ${c.key}: ${c.name}, ${actorNote(c.asset)}`).join('\n')}
Đạo cụ:
${props.map((p) => `- ${p}: ${findItem('prop', p)?.name ?? p}${entries.props[p] ? `, rộng khoảng ${entries.props[p].width}` : ''}`).join('\n') || '(không có)'}`
  const text = `Kịch bản:\n${JSON.stringify(script)}${note ? `\n\nYêu cầu thêm về dàn cảnh: ${note}` : ''}`
  const schema = stagingSchema(props)
  const onText = writing('Claude đang dàn cảnh...', 0.05, 0.9, 9000)
  const { raw } = await ask({ model: MODEL, system, content: [{ type: 'text', text }], schema, onText })
  const heights = Object.fromEntries(Object.entries(entries.props).map(([p, e]) => [p, e.height]))
  const actorHeights = Object.fromEntries(script.characters.flatMap((c) => {
    const bounds = boundsOf(c.asset)
    return bounds ? [[c.asset, -bounds.y]] : []
  }))
  const project = assemble(id!, script, schema.parse(raw), heights, actorHeights)
  const errors = checkReferences(project)
  if (errors.length) die(errors.join('\n'))
  writeFileSync(projectFile, JSON.stringify(project, null, 2) + '\n')
  save({ ...story, built: scriptHash(story), boardApproved: null })
}

/** Storyboard dạng chữ, đọc từ project.json. */
const board = () => (existsSync(projectFile) ? textBoard(projectSchema.parse(readJson(projectFile))) : null)

/** Dữ liệu cho trang Video. */
function state() {
  const story = load()
  const built = story.built === scriptHash(story) && existsSync(projectFile)
  const library = listLibrary().filter((i) => i.id !== PAPER)
  return {
    exists: true,
    input: story.input,
    voices: story.voices,
    plan: story.plan,
    library: library.map((i) => ({ ...i, thumb: existsSync(thumbFile(i)) })),
    /** tên hiển thị của bối cảnh và đạo cụ */
    names: Object.fromEntries(listLibrary().filter((i) => i.type !== 'character').map((i) => [i.id, i.name])),
    script: story.script,
    scriptApproved: !!story.script && story.approved === scriptHash(story),
    board: board(),
    boardStale: existsSync(projectFile) && !built,
    boardApproved: built && story.boardApproved === projectHash(),
  }
}

if (step === 'status') {
  console.log(JSON.stringify(existsSync(storyFile) ? state() : { exists: false }))
} else if (step === 'create') {
  if (existsSync(storyFile)) die('Dự án này đã có kịch bản')
  const idea: Story['input'] = { idea: String(input.idea ?? '').trim(), seconds: Number(input.seconds) || 60, audience: String(input.audience ?? '').trim() }
  if (!idea.idea) die('Chưa nhập ý tưởng')
  const refs = saveRefs(input.images)
  if (refs.length) idea.refs = refs
  const voices = await voiceList()
  const { title, plan, note } = await makePlan(idea, ideaText(idea))
  save({ input: idea, voices, title, plan, script: null, approved: null, built: null, boardApproved: null })
  progress(1, `Đã liệt kê nhân vật và bối cảnh${note}`)
} else if (step === 'replan') {
  const story = load()
  if (story.script) die('Đã có kịch bản, không lập lại danh sách được')
  if (!input.note) die('Chưa nhập yêu cầu sửa')
  const { title, plan } = await makePlan(
    story.input,
    `${ideaText(story.input)}\n\nDanh sách hiện tại:\n${JSON.stringify(story.plan.elements)}\n\nSửa danh sách theo yêu cầu: ${input.note}`,
  )
  // giữ những hình đã lỡ vẽ cho các mục còn lại
  plan.elements = plan.elements.map((e) => {
    const old = story.plan.elements.find((o) => o.type === e.type && o.key === e.key)
    return old?.created ? { ...e, created: old.created } : e
  })
  save({ ...story, title, plan })
  progress(1, 'Đã cập nhật danh sách')
} else if (step === 'assets') {
  const story = load()
  if (story.script) die('Danh sách này đã được duyệt')
  await prepare(story)
} else if (step === 'revise') {
  const story = load()
  if (!input.note) die('Chưa nhập yêu cầu sửa')
  const { script } = await writeScript(
    story,
    `Kịch bản hiện tại:\n${JSON.stringify(withScript(story))}\n\nSửa theo yêu cầu sau, giữ nguyên mọi phần không được nhắc tới: ${input.note}`,
    0.05,
  )
  save({ ...story, script })
  progress(1, 'Đã sửa kịch bản')
} else if (step === 'save') {
  const story = load()
  withScript(story)
  save({ ...story, script: cleanScript(input.script, story.plan, story.voices[0].id) })
  console.log(JSON.stringify({ ok: true }))
} else if (step === 'approve-script') {
  const story = load()
  withScript(story)
  save({ ...story, approved: scriptHash(story) })
  console.log(JSON.stringify({ ok: true }))
} else if (step === 'build') {
  await build(load(), String(input.note ?? ''))
  progress(1, 'Đã dựng storyboard')
} else if (step === 'approve-storyboard') {
  const story = load()
  if (story.built !== scriptHash(story) || !existsSync(projectFile)) die('Storyboard chưa khớp kịch bản, hãy tạo lại')
  save({ ...story, boardApproved: projectHash() })
  console.log(JSON.stringify({ ok: true }))
} else {
  die('--step không hợp lệ')
}
