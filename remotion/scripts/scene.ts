/**
 * Sửa riêng một cảnh theo yêu cầu, rồi tạo lại ảnh duyệt của phần bị ảnh hưởng.
 * npm run scene -- <dự án> --scene=<id cảnh>          (yêu cầu sửa trong biến môi trường SCENE_NOTE)
 * npm run scene -- <dự án> --scene=<id cảnh> --shots  (góc máy sửa tay, JSON trong biến môi trường SCENE_SHOTS)
 * npm run scene -- <dự án> --scene=<id cảnh> --undo   (trả lại bản trước lần sửa gần nhất)
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { PROP_FILES } from '../src/engine/propFiles'
import { buildTimeline, resolveTime } from '../src/engine/timeline'
import { checkReferences } from '../src/engine/validate'
import { projectSchema } from '../src/schema'
import { ask } from './ask'
import { loadApproved, saveApproved, stagingHash } from './board'
import { die, flag, jsonMode, loadManifest, progress, projectId, readJson } from './lib'
import { nameOf } from './library-lib'
import { flatten, sceneEditSchema, toShot, unflatten } from './scene-spec'

const MODEL = process.env.STORY_MODEL || process.env.DESIGN_MODEL || 'claude-opus-5-5'
const id = projectId()
const sceneId = flag('scene') ?? ''
const file = `projects/${id}/project.json`
const storyFile = `projects/${id}/story.json`
const backupDir = `projects/${id}/scene-backup`
const backup = `${backupDir}/${sceneId}.json`

type Raw = { scenes: Record<string, unknown>[] }
const raw = readJson(file) as Raw
const project = projectSchema.parse(raw)
const index = project.scenes.findIndex((s) => s.id === sceneId)
if (index < 0 || !/^[A-Za-z0-9_-]+$/.test(sceneId)) die('Không có cảnh này trong dự án')

const hash = () => createHash('sha1').update(readFileSync(file, 'utf8')).digest('hex').slice(0, 16)

/** Ghi cảnh mới vào project.json; storyboard chữ đã duyệt thì vẫn coi là đã duyệt (duyệt tiếp bằng ảnh). */
function replace(scene: Record<string, unknown>) {
  const next = { ...raw, scenes: raw.scenes.map((s, i) => (i === index ? scene : s)) }
  const parsed = projectSchema.parse(next)
  const errors = checkReferences(parsed)
  if (errors.length) die(errors.join('\n'))
  const before = hash()
  writeFileSync(file, JSON.stringify(next, null, 2) + '\n')
  if (!existsSync(storyFile)) {
    const approved = loadApproved(id)
    if (approved.board === stagingHash(project)) saveApproved(id, { ...approved, board: stagingHash(parsed) })
    return
  }
  const story = readJson(storyFile) as { boardApproved: string | null }
  if (story.boardApproved === before)
    writeFileSync(storyFile, JSON.stringify({ ...story, boardApproved: hash() }, null, 2) + '\n')
}

function rerender() {
  progress(0.6, 'Đang tạo lại ảnh duyệt của cảnh...')
  execFileSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/review.ts', id, '--stage=storyboard', '--outdated', ...(jsonMode ? ['--json'] : [])],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  )
}

/** Lưu bản cũ để hoàn tác, ghi bản mới và chụp lại ảnh. */
function apply(changes: Record<string, unknown>) {
  mkdirSync(backupDir, { recursive: true })
  writeFileSync(backup, JSON.stringify(raw.scenes[index], null, 2) + '\n')
  replace({ ...raw.scenes[index], ...changes })
  rerender()
}

if (process.argv.includes('--shots')) {
  const scene = project.scenes[index]
  const input = sceneEditSchema.shape.shots.parse(JSON.parse(process.env.SCENE_SHOTS || '[]'))
  if (!input.length) die('Cảnh phải có ít nhất một góc máy')
  const targets = new Set([...scene.characters.map((c) => c.id), ...scene.props.map((p) => p.id)])
  const time = buildTimeline(project, loadManifest(id)).scenes[index]
  // máy quay xét góc theo thứ tự trong danh sách nên phải xếp theo thời điểm bắt đầu
  const shots = input
    .map((s) => toShot(s, scene, targets))
    .map((shot) => ({ shot, start: resolveTime(shot.at, time) }))
    .sort((a, b) => a.start - b.start)
  if (shots.some((s, i) => i > 0 && s.start - shots[i - 1].start < 0.05)) die('Hai góc máy đang bắt đầu cùng một lúc')
  if (shots.some((s) => s.start >= time.seconds)) die('Có góc máy bắt đầu sau khi cảnh đã hết')
  progress(0.3, 'Đang lưu góc máy...')
  apply({ shots: shots.map((s) => s.shot) })
  progress(1, 'Đã lưu góc máy')
} else if (process.argv.includes('--undo')) {
  if (!existsSync(backup)) die('Cảnh này chưa sửa lần nào')
  // giữ lời thoại hiện tại: có thể đã được sửa sau lần sửa cảnh
  replace({ ...(readJson(backup) as Record<string, unknown>), lines: raw.scenes[index].lines })
  renameSync(backup, `${backup}.undone`)
  rerender()
  progress(1, 'Đã trả lại cảnh trước đó')
} else {
  const note = process.env.SCENE_NOTE?.trim()
  if (!note) die('Chưa nhập yêu cầu sửa')
  const scene = project.scenes[index]
  const name = (key: string) => project.cast[key]?.name ?? key
  const actors = Object.entries(project.cast).filter(([, c]) => c.character)

  const system = `Bạn là đạo diễn hoạt hình giấy cắt, sửa ĐÚNG MỘT cảnh theo yêu cầu của người dùng.
Trả về toàn bộ cảnh sau khi sửa. Mọi thứ không được yêu cầu đổi phải chép lại y nguyên từng con số.
Khung hình 1920x1080, y tăng xuống dưới; chân nhân vật đứng ở y khoảng 950-975. Ngoài khung: x < 0 hoặc x > 1920.
Hai người nói chuyện thì quay mặt vào nhau (bên trái quay right, bên phải quay left).
Thở, chớp mắt, nhép miệng và bước đi đã tự động, không cần thêm.
Không đổi được lời thoại, tiêu đề, bối cảnh, hình dáng nhân vật; nếu được yêu cầu thì ghi rõ trong summary.
Nhân vật dùng được: ${actors.map(([key, c]) => `${key} (${c.name})`).join(', ')}.
Đạo cụ dùng được (asset): ${Object.keys(PROP_FILES).map((p) => `${p} (${nameOf('prop', p)})`).join(', ')}. elephant rất to (rộng khoảng 700).`
  const lines = scene.lines.map((l, i) => `${i}. ${name(l.speaker)}: ${l.text}`).join('\n') || '(cảnh không có lời thoại)'
  const text = `Bối cảnh: ${scene.environment}
Lời thoại (số thứ tự dùng cho "line"):
${lines}

Cảnh hiện tại:
${JSON.stringify(flatten(scene))}

Yêu cầu sửa: ${note}`

  let shown = 0
  progress(0.05, 'Đang gửi yêu cầu cho Claude...')
  const answer = await ask({
    model: MODEL,
    system,
    content: [{ type: 'text', text }],
    schema: sceneEditSchema,
    onText: (length) => {
      if (length - shown <= 400) return
      shown = length
      progress(Math.min(0.55, 0.1 + length / 9000), 'Claude đang dàn lại cảnh...')
    },
  })
  const edit = sceneEditSchema.parse(answer.raw)
  const speakers = new Set(scene.lines.map((l) => l.speaker))
  const changes = unflatten(edit, scene, speakers, new Set(actors.map(([key]) => key)))

  apply(changes)
  progress(1, `${edit.summary}${answer.note}`)
}
