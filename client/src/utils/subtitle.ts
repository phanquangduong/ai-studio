export interface Cue {
  start: number
  end: number
  text: string
}

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

/** Định dạng mốc thời gian: SRT dùng dấu phẩy (00:00:01,500), VTT dùng dấu chấm. */
export function formatTimestamp(seconds: number, separator: ',' | '.' = ','): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000))
  const ms = totalMs % 1000
  const totalSec = Math.floor(totalMs / 1000)
  const s = totalSec % 60
  const m = Math.floor(totalSec / 60) % 60
  const h = Math.floor(totalSec / 3600)
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(ms, 3)}`
}

/** Hiển thị ngắn gọn cho giao diện, ví dụ 1:05 hoặc 1:02:03 */
export function formatShort(seconds: number): string {
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor(total / 60) % 60
  const s = total % 60
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

const usable = (cues: Cue[]) => cues.filter((c) => c.text.trim())

export function toSrt(cues: Cue[]): string {
  return usable(cues)
    .map((c, i) => `${i + 1}\n${formatTimestamp(c.start)} --> ${formatTimestamp(c.end)}\n${c.text.trim()}\n`)
    .join('\n')
}

export function toVtt(cues: Cue[]): string {
  const body = usable(cues)
    .map((c) => `${formatTimestamp(c.start, '.')} --> ${formatTimestamp(c.end, '.')}\n${c.text.trim()}\n`)
    .join('\n')
  return `WEBVTT\n\n${body}`
}

export function toTxt(cues: Cue[]): string {
  return usable(cues).map((c) => c.text.trim()).join('\n') + '\n'
}

export function downloadText(filename: string, content: string, mime: string): void {
  // BOM giúp một số trình phát/Notepad đọc đúng tiếng Việt
  const blob = new Blob(['\ufeff', content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
