/**
 * Tạo giọng đọc cho mọi câu thoại bằng TTS server của ai-studio, cắt khoảng lặng,
 * đo độ dài + biên độ và ghi audio-manifest.json. Câu không đổi thì dùng lại.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { lineKey } from '../src/engine/timeline'
import type { Manifest } from '../src/schema'
import { flag, loadProject, manifestPath, progress, projectId } from './lib'

const TTS_URL = process.env.TTS_URL ?? 'http://localhost:8000'

/** Đọc WAV PCM16 mono. */
function readWav(buf: Buffer) {
  let at = 12
  let rate = 0
  while (at + 8 <= buf.length) {
    const id = buf.toString('ascii', at, at + 4)
    const size = buf.readUInt32LE(at + 4)
    if (id === 'fmt ') {
      if (buf.readUInt16LE(at + 8) !== 1 || buf.readUInt16LE(at + 10) !== 1 || buf.readUInt16LE(at + 22) !== 16)
        throw new Error('Chỉ hỗ trợ WAV PCM16 mono')
      rate = buf.readUInt32LE(at + 12)
    }
    if (id === 'data') {
      const n = Math.floor(Math.min(size, buf.length - at - 8) / 2)
      return { rate, samples: Int16Array.from({ length: n }, (_, i) => buf.readInt16LE(at + 8 + i * 2)) }
    }
    at += 8 + size + (size % 2)
  }
  throw new Error('WAV không có dữ liệu')
}

function writeWav(file: string, samples: Int16Array, rate: number) {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + samples.length * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2))
  writeFileSync(file, b)
}

function trim(samples: Int16Array, rate: number) {
  const loud = (v: number) => Math.abs(v) > 400
  const first = samples.findIndex(loud)
  if (first < 0) throw new Error('TTS trả về audio im lặng')
  let last = samples.length - 1
  while (!loud(samples[last])) last--
  const pad = Math.round(rate * 0.08)
  return samples.slice(Math.max(0, first - pad), Math.min(samples.length, last + pad))
}

function envelope(samples: Int16Array, rate: number) {
  const win = Math.round(rate / 30)
  const rms = Array.from({ length: Math.ceil(samples.length / win) }, (_, i) => {
    const part = samples.subarray(i * win, (i + 1) * win)
    return Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length)
  })
  const top = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.95)] || 1
  return rms.map((v) => Math.round(Math.min(1, v / top) * 100) / 100)
}

const id = projectId()
const project = loadProject(id)
const dir = `projects/${id}/audio`
mkdirSync(`public/${dir}`, { recursive: true })
const manifest: Manifest = { lines: {} }
// --redo=<id cảnh>:<số câu> đọc lại câu đó dù đã có file
const redo = flag('redo')

const total = project.scenes.reduce((n, s) => n + s.lines.length, 0)
let done = 0
for (const scene of project.scenes) {
  for (const [i, line] of scene.lines.entries()) {
    const voice = project.cast[line.speaker]?.voice
    if (!voice) throw new Error(`Người nói "${line.speaker}" không có trong cast`)
    const file = `${dir}/${createHash('sha1').update(`${voice}|${line.text}`).digest('hex').slice(0, 12)}.wav`

    if (!existsSync(`public/${file}`) || redo === lineKey(scene.id, i)) {
      const res = await fetch(`${TTS_URL}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: line.text, engine: 'vieneu', voice, speed: 1 }),
      }).catch(() => {
        throw new Error(`Không gọi được TTS server ở ${TTS_URL}. Chạy "uv run dev" trong server/.`)
      })
      if (!res.ok) throw new Error(`TTS lỗi ${res.status}: ${await res.text()}`)
      const wav = readWav(Buffer.from(await res.arrayBuffer()))
      writeWav(`public/${file}`, trim(wav.samples, wav.rate), wav.rate)
    }

    const { samples, rate } = readWav(readFileSync(`public/${file}`))
    manifest.lines[lineKey(scene.id, i)] = {
      file,
      duration: samples.length / rate,
      text: line.text,
      voice,
      envelope: envelope(samples, rate),
    }
    progress(++done / total, `Giọng đọc ${done}/${total}`)
  }
}

writeFileSync(manifestPath(id), JSON.stringify(manifest))
console.log(`Đã ghi ${manifestPath(id)} (${Object.keys(manifest.lines).length} câu)`)
