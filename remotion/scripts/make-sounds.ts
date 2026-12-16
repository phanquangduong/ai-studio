/** Tổng hợp nhạc nền và hiệu ứng âm thanh (không dùng file bên ngoài). */
import { mkdirSync, writeFileSync } from 'node:fs'

const SR = 44100
const DIR = 'public/assets/audio'
let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

function wav(name: string, samples: Float32Array, peak: number) {
  const max = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6)
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + samples.length * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(SR, 24)
  b.writeUInt32LE(SR * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((v, i) => b.writeInt16LE(Math.round((v / max) * peak * 32767), 44 + i * 2))
  writeFileSync(`${DIR}/${name}.wav`, b)
}

const make = (sec: number, f: (t: number, i: number) => number) =>
  Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => f(i / SR, i))

/** Dây gảy Karplus-Strong. */
function pluck(out: Float32Array, at: number, freq: number, gain: number, sec = 1.8) {
  const period = Math.round(SR / freq)
  const ring = Float32Array.from({ length: period }, rnd)
  const start = Math.round(at * SR)
  for (let i = 0; i < sec * SR; i++) {
    const k = i % period
    const v = ring[k]
    ring[k] = 0.996 * 0.5 * (ring[k] + ring[(k + 1) % period])
    out[(start + i) % out.length] += v * gain // vòng lại để loop liền mạch
  }
}

mkdirSync(DIR, { recursive: true })

// nhạc nền: ngũ cung, 16 ô nhịp 2/4, ~90 bpm
const beat = 60 / 90
const scale = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25, 783.99]
const melody = [0, 2, 3, -1, 5, 3, 2, -1, 3, 5, 6, 5, 3, -1, 2, 0, 2, 3, 5, -1, 7, 6, 5, -1, 3, 2, 3, 5, 2, -1, 0, -1]
const music = new Float32Array(Math.round(melody.length * beat * SR))
melody.forEach((n, i) => {
  if (n >= 0) pluck(music, i * beat, scale[n], 0.5)
  if (i % 4 === 0) pluck(music, i * beat, [146.83, 196, 220, 146.83][(i / 4) % 4], 0.6, 2.4)
  if (i % 2 === 1) pluck(music, i * beat + beat / 2, scale[2], 0.12, 0.8)
})
wav('music', music, 0.55)

let low = 0
wav('whoosh', make(0.8, (t) => {
  low += (rnd() - low) * (0.02 + 0.25 * Math.sin((t / 0.8) * Math.PI))
  return low * Math.sin((t / 0.8) * Math.PI) ** 2
}), 0.5)
wav('pop', make(0.18, (t) => Math.sin(2 * Math.PI * (300 * t + 1400 * t * t)) * Math.exp(-t * 26)), 0.6)
wav('knock', make(0.25, (t) => (Math.sin(2 * Math.PI * 170 * t) + rnd() * 0.3) * Math.exp(-t * 30)), 0.7)
wav('chime', make(1.6, (t) => [880, 1318.5, 1760].reduce((s, f, k) => s + Math.sin(2 * Math.PI * f * t) / (k + 1), 0) * Math.exp(-t * 3)), 0.5)
let ph = 0
wav('elephant', make(1.3, (t) => {
  const f = 330 + 190 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + Math.sin(2 * Math.PI * 17 * t) * 24
  ph += f / SR
  const saw = 2 * (ph % 1) - 1
  return (saw * 0.7 + rnd() * 0.15) * Math.min(1, t * 12) * Math.min(1, (1.3 - t) * 4)
}), 0.45)
wav('laugh', make(1.2, (t) => Math.sin(2 * Math.PI * (520 - 90 * t) * t) * Math.max(0, Math.sin(2 * Math.PI * 5 * t)) * (1 - t / 1.2)), 0.25)

console.log('Đã sinh âm thanh vào', DIR)
