/** Typography động: tiêu đề, nhãn chương, từ khoá, chú thích, bài học, sơ đồ. */
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import type { TitleSpec } from '../schema'

export const HAND = "'Patrick Hand', cursive"
export const SANS = "'Be Vietnam Pro', sans-serif"
const INK = '#3a2416'
const card: React.CSSProperties = {
  background: '#f8edd2',
  border: '4px solid #fbf6e8',
  boxShadow: '8px 12px 0 rgba(50,25,5,0.28)',
  color: INK,
  borderRadius: '6px 14px 8px 12px',
}

/** Từng từ bật lên lệch nhịp. */
function Words({ text, frame, fps, step = 3 }: { text: string; frame: number; fps: number; step?: number }) {
  return (
    <>
      {text.split(' ').map((word, i) => {
        const s = spring({ frame: frame - i * step, fps, config: { damping: 11, mass: 0.7 } })
        return (
          <span key={i} style={{ display: 'inline-block', marginRight: '0.28em', opacity: Math.min(1, s * 1.4), transform: `translateY(${(1 - s) * 50}px) rotate(${(1 - s) * (i % 2 ? 9 : -9)}deg)` }}>
            {word}
          </span>
        )
      })}
    </>
  )
}

export function Title({ spec }: { spec: TitleSpec }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = Math.round(spec.duration * fps)
  const enter = spring({ frame, fps, config: { damping: 12 } })
  const exit = interpolate(frame, [total - 10, total], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const at = spec.position
  const placed = (y: number): React.CSSProperties => ({ position: 'absolute', left: at?.x ?? 960, top: at?.y ?? y, transform: 'translate(-50%,-50%)', whiteSpace: 'nowrap' })

  let body: React.ReactNode
  switch (spec.kind) {
    case 'title':
      body = (
        <div style={{ ...placed(430), textAlign: 'center', color: INK, fontFamily: HAND }}>
          <div style={{ fontSize: 190, lineHeight: 1.1 }}><Words text={spec.text} frame={frame} fps={fps} step={5} /></div>
          {spec.subtext && (
            <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 40, color: '#a8452f', opacity: interpolate(frame, [20, 34], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
              {spec.subtext}
            </div>
          )}
        </div>
      )
      break
    case 'chapter':
      body = (
        <div style={{ ...card, position: 'absolute', left: -20 + (enter - 1) * 600, top: 60, padding: '14px 44px 14px 70px', fontFamily: HAND, fontSize: 58 }}>
          {spec.text}
        </div>
      )
      break
    case 'keyword':
      body = (
        <div style={{ ...placed(240), ...card, background: '#a8452f', color: '#fbf1da', padding: '10px 46px', fontFamily: HAND, fontSize: 104, transform: `translate(-50%,-50%) scale(${interpolate(enter, [0, 1], [2.2, 1])}) rotate(-4deg)`, opacity: Math.min(1, enter * 1.5) }}>
          {spec.text}
        </div>
      )
      break
    case 'caption':
      body = (
        <div style={{ ...placed(150), ...card, padding: '12px 36px', fontFamily: HAND, fontSize: 56, opacity: enter }}>
          {spec.text}
        </div>
      )
      break
    case 'moral':
      body = (
        <div style={{ ...placed(470), ...card, whiteSpace: 'normal', width: 1300, padding: '60px 80px', textAlign: 'center', fontFamily: HAND, transform: `translate(-50%,-50%) scale(${0.85 + enter * 0.15}) rotate(-0.8deg)` }}>
          <div style={{ fontSize: 60, color: '#a8452f' }}>{spec.text}</div>
          <div style={{ fontSize: 84, lineHeight: 1.3 }}><Words text={spec.subtext ?? ''} frame={frame - 12} fps={fps} step={4} /></div>
        </div>
      )
      break
    case 'diagram':
      body = (
        <AbsoluteFill style={{ fontFamily: HAND, color: INK, alignItems: 'center', justifyContent: 'center', gap: 70, paddingBottom: 160 }}>
          <div style={{ fontSize: 88 }}><Words text={spec.text} frame={frame} fps={fps} /></div>
          <div style={{ display: 'flex', gap: 60 }}>
            {(spec.items ?? []).map((item, i) => {
              const s = spring({ frame: frame - 14 - i * Math.round(fps * 0.6), fps, config: { damping: 10 } })
              return (
                <div key={i} style={{ ...card, width: 430, padding: '36px 24px', textAlign: 'center', transform: `scale(${s}) rotate(${[-2.5, 1.5, -1][i % 3]}deg)` }}>
                  <div style={{ fontSize: 54, color: '#55693f' }}>{item.label}</div>
                  <div style={{ height: 6, width: `${s * 70}%`, margin: '14px auto', background: '#d99a26', borderRadius: 3 }} />
                  {item.image && <Img src={staticFile(item.image)} style={{ width: 230, height: 230, objectFit: 'contain' }} />}
                  <div style={{ fontSize: 66 }}>{item.value}</div>
                </div>
              )
            })}
          </div>
        </AbsoluteFill>
      )
      break
  }
  return <AbsoluteFill style={{ opacity: exit }}>{body}</AbsoluteFill>
}
