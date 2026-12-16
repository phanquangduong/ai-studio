import { config } from '../config'

const BASE_URL = config.apiUrl

export interface Engine {
  id: string
  name: string
  description: string
  supports_speed: boolean
  supports_clone: boolean
}

export interface Voice {
  id: string
  engine: string
  group: string
  label: string
  custom: boolean
}

export interface TTSRequest {
  text: string
  engine: string
  voice: string
  speed: number
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const err = await res.json().catch(() => null)
  return typeof err?.detail === 'string' ? err.detail : `${fallback} (${res.status})`
}

export async function fetchEngines(): Promise<Engine[]> {
  const res = await fetch(`${BASE_URL}/api/engines`)
  if (!res.ok) throw new Error(await errorMessage(res, 'Không tải được danh sách model'))
  const data = await res.json()
  if (!Array.isArray(data.engines)) {
    throw new Error('API trả về định dạng cũ - hãy khởi động lại server (uv run dev)')
  }
  return data.engines
}

export async function fetchVoices(): Promise<Voice[]> {
  const res = await fetch(`${BASE_URL}/api/voices`)
  if (!res.ok) throw new Error(await errorMessage(res, 'Không tải được danh sách giọng'))
  const data = await res.json()
  if (!Array.isArray(data.voices)) {
    throw new Error('API trả về định dạng cũ - hãy khởi động lại server (uv run dev)')
  }
  return data.voices
}

/** Clone giọng từ file audio mẫu. Lần đầu server phải tải model nên có thể rất lâu. */
export async function cloneVoice(name: string, file: File, signal?: AbortSignal): Promise<Voice> {
  const form = new FormData()
  form.append('name', name)
  form.append('file', file)
  const res = await fetch(`${BASE_URL}/api/voices/clone`, { method: 'POST', body: form, signal })
  if (!res.ok) throw new Error(await errorMessage(res, 'Clone giọng thất bại'))
  return res.json()
}

export async function deleteVoice(engine: string, voiceId: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/api/voices/${encodeURIComponent(engine)}/${encodeURIComponent(voiceId)}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw new Error(await errorMessage(res, 'Xóa giọng thất bại'))
}

function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

/**
 * Gọi API streaming (NDJSON): báo tiến độ 0..1 qua onProgress,
 * kết thúc trả về Blob audio/wav.
 */
export async function synthesize(
  req: TTSRequest,
  onProgress: (progress: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const res = await fetch(`${BASE_URL}/api/tts/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(await errorMessage(res, 'Lỗi server'))

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let blob: Blob | null = null

  const handle = (line: string) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    if (msg.error) throw new Error(msg.error)
    if (msg.done) blob = base64ToBlob(msg.audio, 'audio/wav')
    else if (typeof msg.progress === 'number') onProgress(msg.progress)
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

  if (!blob) throw new Error('Server không trả về audio')
  onProgress(1)
  return blob
}
