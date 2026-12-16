/**
 * Đổi giọng theo nhân vật và duyệt giọng đọc.
 * npm run voices -- <dự án> --step=voices|approve
 * voices nhận {"voices": {"<khoá cast>": "<id giọng VieNeu>"}} trong biến môi trường STORY_INPUT.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { projectSchema } from '../src/schema'
import { approveAudio } from './audio-state'
import { die, flag, loadManifest, projectId, readJson } from './lib'
import { NARRATOR } from './story-spec'

const id = projectId()
const file = `projects/${id}/project.json`
const storyFile = `projects/${id}/story.json`
const raw = readJson(file) as { cast: Record<string, { voice: string }> }
const step = flag('step')
const hash = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 16)

type Story = {
  script: { narratorVoice: string; characters: { key: string; voice: string }[] }
  approved: string | null
  built: string | null
  boardApproved: string | null
}

async function setVoices(voices: Record<string, string>) {
  const url = process.env.TTS_URL ?? 'http://localhost:8000'
  const res = await fetch(`${url}/api/voices`).catch(() => die(`Không gọi được TTS server ở ${url}`))
  const list = (await res.json()) as { voices: { id: string; engine: string }[] }
  const known = new Set(list.voices.filter((v) => v.engine === 'vieneu').map((v) => v.id))
  for (const [key, voice] of Object.entries(voices)) {
    if (!raw.cast[key]) die(`Không có nhân vật "${key}"`)
    if (!known.has(voice)) die(`Không có giọng "${voice}"`)
    raw.cast[key].voice = voice
  }
  const before = hash(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify(raw, null, 2) + '\n')
  if (!existsSync(storyFile)) return

  // dự án từ ý tưởng: kịch bản cũng ghi giọng; đổi giọng không làm mất duyệt kịch bản / storyboard chữ
  const story = readJson(storyFile) as Story
  const scriptBefore = hash(JSON.stringify(story.script))
  for (const [key, voice] of Object.entries(voices)) {
    if (key === NARRATOR) story.script.narratorVoice = voice
    for (const c of story.script.characters) if (c.key === key) c.voice = voice
  }
  const scriptAfter = hash(JSON.stringify(story.script))
  if (story.approved === scriptBefore) story.approved = scriptAfter
  if (story.built === scriptBefore) story.built = scriptAfter
  if (story.boardApproved === before) story.boardApproved = hash(readFileSync(file, 'utf8'))
  writeFileSync(storyFile, JSON.stringify(story, null, 2) + '\n')
}

if (step === 'voices') {
  const { voices } = JSON.parse(process.env.STORY_INPUT || '{}') as { voices?: Record<string, string> }
  await setVoices(voices ?? {})
} else if (step === 'approve') {
  approveAudio(id, projectSchema.parse(raw), loadManifest(id))
} else {
  die('--step không hợp lệ')
}
console.log(JSON.stringify({ ok: true }))
