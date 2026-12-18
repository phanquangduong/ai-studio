import { config } from '@/config'

const BASE = `${config.apiUrl}/api/video/projects`

export type Stage = 'assets' | 'storyboard'
export type Job = 'audio' | 'review-assets' | 'review-storyboard' | 'render' | 'variant' | 'variant-reset' | 'design' | 'story' | 'scene'
export type ApprovalState = 'none' | 'approved' | 'stale'

export type VideoProject = { id: string; title: string }
export type ReviewItem = {
  group: string
  label: string
  file: string
  text?: string
  /** đổi khi nội dung ảnh đổi, dùng để tránh cache */
  hash: string
  state: ApprovalState
  /** ảnh đang xem được tạo từ nội dung cũ */
  outdated: boolean
  /** 0 = mẫu gốc (chỉ có ở phần tạo hình) */
  variant?: number
  /** chỉ nhân vật: mô tả từng phần, sửa được */
  sections?: { key: string; label: string; value: string; colors?: string[] }[]
  /** đã có mảnh do Claude vẽ */
  designed?: boolean
  /** hình Claude tạo cho kho chung: không có "đổi mẫu", sửa bằng mô tả */
  custom?: boolean
}
export type Review = {
  approval: ApprovalState
  items: ReviewItem[]
  /** số ảnh cần có */
  total: number
}
export type RefImage = { type: 'image/jpeg'; data: string }
export type Idea = { idea: string; seconds: number; audience: string; images?: RefImage[] }
export type Script = {
  title: string
  note: string
  moral: string
  narratorVoice: string
  characters: { key: string; name: string; voice: string; asset: string }[]
  scenes: { setting: string; summary: string; label?: string; props: string[]; lines: { speaker: string; text: string }[] }[]
}
export type AssetType = 'character' | 'environment' | 'prop'
/** Một thứ truyện cần: nhân vật, bối cảnh hoặc đạo cụ. */
export type PlanElement = {
  type: AssetType
  key: string
  name: string
  kind: 'human' | 'creature' | 'none'
  description: string
  /** mã hình trong kho dùng thay được, rỗng nếu chưa có */
  similar: string
  difference: string
  /** đã vẽ (lần duyệt trước bị dở) */
  created?: string
}
export type LibraryItem = { type: AssetType; id: string; name: string; description: string; thumb: boolean }
export type BoardScene = {
  id: string
  setting: string
  characters: { name: string; x: number; enters: boolean; actions: string[] }[]
  props: string[]
  shots: { preset: string; line: number | null; target: string | null }[]
  lines: { speaker: string; text: string }[]
}
export type Story = {
  exists: true
  input: Idea
  voices: { id: string; label: string; group?: string }[]
  plan: { note: string; elements: PlanElement[] }
  library: LibraryItem[]
  /** tên hiển thị của bối cảnh và đạo cụ */
  names: Record<string, string>
  /** null khi danh sách hình chưa được duyệt */
  script: Script | null
  scriptApproved: boolean
  board: BoardScene[] | null
  boardStale: boolean
  boardApproved: boolean
}
export type Shot = {
  preset: string
  /** line -1 = tính từ đầu cảnh */
  at: { line: number; edge: 'start' | 'end'; offset: number }
  intensity: number
  /** id nhân vật / đạo cụ, "x,y" hoặc rỗng = toàn cảnh */
  target: string
}
export type SceneInfo = {
  id: string
  /** khớp `group` của ảnh ở bước dựng cảnh */
  group: string
  /** có bản trước để hoàn tác */
  undo: boolean
  preview: { version: number; outdated: boolean } | null
  shots?: Shot[]
  lines?: { speaker: string; text: string }[]
  targets?: { id: string; label: string }[]
}
export type AudioLine = {
  scene: string
  sceneNumber: number
  index: number
  speaker: string
  name: string
  text: string
  file: string | null
  version: number
  /** có file khớp đúng lời và giọng hiện tại */
  ready: boolean
}
export type AudioState = { cast: { key: string; name: string; voice: string }[]; lines: AudioLine[]; approved: boolean }
export type Theme = {
  styles: { characters: string; scenery: string }
  /** nhóm → { màu gốc: màu mới } */
  colors: Record<string, Record<string, string>>
}
/** use: tên gọi ngắn; parts: mọi bộ phận dùng màu này */
export type ThemeColor = { hex: string; use: string; parts: string }
export type ThemeState = { current: Theme; groups: { key: string; label: string; colors: ThemeColor[] }[] }
/** Kịch bản / storyboard của dự án viết tay. */
export type Written = { scenes: BoardScene[]; scriptApproved: boolean; boardApproved: boolean }
export type VideoStatus = {
  /** dự án mới: chỉ có kịch bản, chưa có project.json (các trường bên dưới chưa có) */
  draft?: boolean
  title: string
  seconds: number | null
  audioReady: boolean
  errors: string[]
  assets: Review
  storyboard: Review
  scenes?: SceneInfo[]
  written?: Written | null
  audio?: AudioState
  theme?: ThemeState
  video: { outdated: boolean } | null
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch(() => {
    throw new Error(`Không kết nối được server ${config.apiUrl}. Hãy chạy "uv run dev" trong thư mục server.`)
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(
      res.status === 404 && body?.detail === 'Not Found'
        ? 'Server chưa có tính năng video. Hãy khởi động lại server (uv run dev).'
        : (body?.detail ?? `Lỗi server (${res.status})`),
    )
  }
  return res.json()
}

export const fetchProjects = () => request<VideoProject[]>(BASE)
export const fetchStatus = (id: string) => request<VideoStatus>(`${BASE}/${id}`)
const approveUrl = (id: string, stage: Stage, file?: string) =>
  `${BASE}/${id}/approve/${stage}${file ? `?item=${file}` : ''}`
/** Không truyền file = duyệt tất cả. */
export const approve = (id: string, stage: Stage, file?: string) => request(approveUrl(id, stage, file), { method: 'POST' })
export const revoke = (id: string, stage: Stage, file: string) => request(approveUrl(id, stage, file), { method: 'DELETE' })

export const imageUrl = (id: string, stage: Stage, file: string, version: string) =>
  `${BASE}/${id}/review/${stage}/${file}?v=${version}`
export const videoUrl = (id: string, version: number, download = false) =>
  `${BASE}/${id}/video?v=${version}${download ? '&download=true' : ''}`

/** Đọc NDJSON của một tác vụ dài, báo tiến độ 0..1. */
async function readStream(res: Response, onProgress: OnProgress) {
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null)
    throw new Error(
      res.status === 404 && body?.detail === 'Not Found'
        ? 'Server chưa có tính năng này. Hãy khởi động lại server (uv run dev).'
        : typeof body?.detail === 'string' ? body.detail : `Lỗi server (${res.status})`,
    )
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let finished = false

  const handle = (line: string) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    if (msg.error) throw new Error(msg.error)
    if (msg.done) finished = true
    else if (typeof msg.progress === 'number') onProgress(msg.progress, msg.message ?? '')
  }

  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    lines.forEach(handle)
  }
  handle(buffer)
  if (!finished) throw new Error('Mất kết nối trước khi tác vụ hoàn tất')
}

export type OnProgress = (progress: number, message: string) => void
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export async function runJob(id: string, job: Job, onProgress: OnProgress, item?: string, sections?: Record<string, string>) {
  const path = job === 'design' ? 'design' : `jobs/${job}`
  const url = `${BASE}/${id}/${path}${item ? `?item=${item}` : ''}`
  await readStream(await fetch(url, sections ? json('POST', { sections }) : { method: 'POST' }), onProgress)
}

export const sceneVideoUrl = (id: string, scene: string, version: number) =>
  `${BASE}/${id}/scenes/${scene}/video?v=${version}`
export async function sceneJob(
  id: string, scene: string, action: 'preview' | 'edit' | 'undo', onProgress: OnProgress, note?: string,
) {
  const url = `${BASE}/${id}/scenes/${scene}/${action}`
  await readStream(await fetch(url, note ? json('POST', { note }) : { method: 'POST' }), onProgress)
}

export const saveLines = (id: string, scenes: Record<string, string[]>) =>
  request(`${BASE}/${id}/written`, json('PUT', { scenes }))
export const approveWritten = (id: string, what: 'script' | 'storyboard') =>
  request(`${BASE}/${id}/written/approve/${what}`, { method: 'POST' })

export const lineAudioUrl = (id: string, file: string, version: number) => `${BASE}/${id}/audio/${file}?v=${version}`
export const saveVoices = (id: string, voices: Record<string, string>) => request(`${BASE}/${id}/voices`, json('PUT', { voices }))
export const approveAudio = (id: string) => request(`${BASE}/${id}/audio/approve`, { method: 'POST' })
export const redoLine = async (id: string, scene: string, line: number, onProgress: OnProgress) =>
  readStream(await fetch(`${BASE}/${id}/audio/redo?scene=${scene}&line=${line}`, { method: 'POST' }), onProgress)

export const saveShots = async (id: string, scene: string, shots: Shot[], onProgress: OnProgress) =>
  readStream(await fetch(`${BASE}/${id}/scenes/${scene}/shots`, json('POST', { shots })), onProgress)

export const saveTheme = async (id: string, theme: Theme, onProgress: OnProgress) =>
  readStream(await fetch(`${BASE}/${id}/theme`, json('POST', theme)), onProgress)

/** null nếu dự án viết tay (không có kịch bản). */
export async function fetchStory(id: string) {
  const story = await request<Story | { exists: false }>(`${BASE}/${id}/story`)
  return story.exists ? story : null
}

const STORIES = `${config.apiUrl}/api/video/stories`
/** Trả về mã dự án vừa tạo. */
export async function createStory(idea: Idea, onProgress: OnProgress) {
  const res = await fetch(STORIES, json('POST', idea))
  const id = res.headers.get('X-Project-Id')
  await readStream(res, onProgress)
  if (!id) throw new Error('Server không trả về mã dự án')
  return id
}
/** Duyệt danh sách hình: Claude vẽ hình mới rồi viết kịch bản. */
export const prepareStory = async (
  id: string, choices: Record<string, string>, descriptions: Record<string, string>, onProgress: OnProgress,
) => readStream(await fetch(`${BASE}/${id}/story/assets`, json('POST', { choices, descriptions })), onProgress)

export const libraryImageUrl = (type: AssetType, id: string) => `${config.apiUrl}/api/video/library/${type}-${id}.jpeg`

export const storyJob = async (id: string, step: 'revise' | 'build' | 'replan', note: string, onProgress: OnProgress) =>
  readStream(await fetch(`${BASE}/${id}/story/${step}`, json('POST', { note })), onProgress)
export const saveScript = (id: string, script: Script) => request(`${BASE}/${id}/story`, json('PUT', { script }))
export const approveStory = (id: string, what: 'script' | 'storyboard') =>
  request(`${BASE}/${id}/story/approve/${what}`, { method: 'POST' })
