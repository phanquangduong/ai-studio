/**
 * Phụ đề hội thoại, tô sáng từng từ. Không có timing từng từ từ TTS nên chia
 * theo số ký tự trong câu (gần đúng).
 */
import { AbsoluteFill, interpolate } from 'remotion'
import { HAND, SANS } from './Titles'

const CHUNK = 64

/** Cắt câu dài thành các đoạn ngắn, ưu tiên ngắt ở dấu câu. */
function chunks(words: string[]) {
  const out: string[][] = [[]]
  let len = 0
  words.forEach((w) => {
    const last = out[out.length - 1]
    const punct = /[,.!?:…]$/.test(last[last.length - 1] ?? '')
    if (len + w.length > CHUNK || (punct && len > CHUNK * 0.55)) {
      out.push([])
      len = 0
    }
    out[out.length - 1].push(w)
    len += w.length + 1
  })
  return out
}

export function Subtitle({ text, emphasis, speaker, color, progress }: {
  text: string
  emphasis: string[]
  speaker: string
  color: string
  /** 0..1 trong câu */
  progress: number
}) {
  const words = text.split(' ')
  const total = words.reduce((s, w) => s + w.length + 1, 0)
  let seen = 0
  const current = words.findIndex((w) => (seen += w.length + 1) > progress * total)
  const index = current < 0 ? words.length - 1 : current

  let offset = 0
  const all = chunks(words)
  let shown = all[all.length - 1]
  let shownStart = words.length - shown.length
  for (const c of all) {
    if (index < offset + c.length) {
      shown = c
      shownStart = offset
      break
    }
    offset += c.length
  }
  const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const marked = new Set(emphasis.flatMap((e) => e.split(' ').map(clean)))

  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 46 }}>
      <div style={{ position: 'relative', maxWidth: 1500, background: 'rgba(58,36,22,0.93)', color: '#fbf1da', borderRadius: '8px 18px 10px 16px', padding: '24px 44px 20px', textAlign: 'center', fontFamily: SANS, fontWeight: 500, fontSize: 46, lineHeight: 1.4, boxShadow: '6px 9px 0 rgba(40,20,0,0.25)', opacity: interpolate(progress, [0, 0.05], [0, 1], { extrapolateRight: 'clamp' }) }}>
        <div style={{ position: 'absolute', left: 30, top: -34, background: color, color: '#2b170a', padding: '0 22px', borderRadius: 8, fontFamily: HAND, fontWeight: 400, fontSize: 40, transform: 'rotate(-2deg)' }}>
          {speaker}
        </div>
        {shown.map((w, i) => {
          const n = shownStart + i
          return (
            <span key={n} style={{ color: n === index ? '#ffc53d' : marked.has(clean(w)) ? '#ff9a6b' : undefined, opacity: n > index ? 0.55 : 1, fontWeight: marked.has(clean(w)) ? 800 : undefined }}>
              {w}{' '}
            </span>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}
