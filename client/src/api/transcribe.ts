import { config } from '../config'
import type { Cue } from '../utils/subtitle'

const BASE_URL = config.apiUrl

export interface WhisperModel {
  id: string
  /** Mô tả tốc độ và độ chính xác, ví dụ "nhanh, độ chính xác vừa" */
  description: string
}

export interface TranscribeOptions {
  models: WhisperModel[]
  default_model: string
  languages: { id: string; name: string }[]
  max_mb: number
  /** Các chế độ độ dài dòng phụ đề (server cũ có thể không có) */
  line_modes?: LineMode[]
  default_line_mode?: string
}

export interface LineMode {
  id: string
  label: string
}

/** Dùng khi server chưa trả về danh sách chế độ (server cũ chưa khởi động lại) */
export const FALLBACK_LINE_MODES: LineMode[] = [
  { id: 'segment', label: 'Theo câu của model' },
  { id: 'short', label: 'Ngắn (~42 ký tự)' },
  { id: 'medium', label: 'Vừa (~70 ký tự)' },
]

export interface TranscribeResult {
  cues: Cue[]
  language: string
  duration: number
}

export type Stage = 'loading' | 'transcribing'

export async function fetchTranscribeOptions(): Promise<TranscribeOptions> {
  const res = await fetch(`${BASE_URL}/api/transcribe/options`)
  if (!res.ok) throw new Error(`Không tải được tùy chọn phụ đề (${res.status})`)
  const data = await res.json()
  if (!Array.isArray(data.models)) throw new Error('API trả về định dạng cũ - hãy khởi động lại server (uv run dev)')
  // Chấp nhận cả định dạng cũ (mảng chuỗi) nếu server chưa được khởi động lại
  const models: WhisperModel[] = data.models.map((m: string | WhisperModel) =>
    typeof m === 'string' ? { id: m, description: '' } : m,
  )
  return { ...data, models }
}

/** Nhãn hiển thị trong ô chọn model, ví dụ "small - nhanh, độ chính xác vừa" */
export function modelLabel(m: WhisperModel): string {
  return m.description ? `${m.id} - ${m.description}` : m.id
}

/**
 * Gửi file lên server, nhận NDJSON: báo giai đoạn qua onStage, tiến độ 0..1 qua onProgress,
 * kết thúc trả về danh sách cue.
 */
export async function transcribe(
  file: File,
  language: string,
  model: string,
  lineMode: string,
  handlers: { onStage: (stage: Stage) => void; onProgress: (progress: number) => void },
  signal?: AbortSignal,
): Promise<TranscribeResult> {
  const form = new FormData()
  form.append('file', file)
  form.append('language', language)
  form.append('model', model)
  form.append('line_mode', lineMode)

  const res = await fetch(`${BASE_URL}/api/transcribe/stream`, { method: 'POST', body: form, signal })
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => null)
    throw new Error(typeof err?.detail === 'string' ? err.detail : `Lỗi server (${res.status})`)
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let result: TranscribeResult | null = null

  const handle = (line: string) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    if (msg.error) throw new Error(msg.error)
    if (msg.stage) handlers.onStage(msg.stage)
    else if (typeof msg.progress === 'number') handlers.onProgress(msg.progress)
    else if (msg.done) result = { cues: msg.cues, language: msg.language, duration: msg.duration }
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

  if (!result) throw new Error('Server không trả về kết quả')
  handlers.onProgress(1)
  return result
}
