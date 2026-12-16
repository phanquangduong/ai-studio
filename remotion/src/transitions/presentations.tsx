/** Hiệu ứng chuyển cảnh cho <TransitionSeries>. Cảnh mới nằm trên cảnh cũ. */
import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions'
import { AbsoluteFill, useVideoConfig } from 'remotion'
import type { TRANSITIONS } from '../schema'

type Props = TransitionPresentationComponentProps<Record<string, unknown>>
type Size = { w: number; h: number }
type Look = { entering?: React.CSSProperties; exiting?: React.CSSProperties; edge?: React.ReactNode }

const polygon = (pts: [number, number][]) => `polygon(${pts.map(([x, y]) => `${x}px ${y}px`).join(',')})`
const jag = (i: number) => Math.sin(i * 12.9) * 18 + Math.sin(i * 4.7) * 14

/** đường răng cưa dọc tại x, hoặc ngang tại y */
const torn = (pos: number, len: number, vertical: boolean): [number, number][] =>
  Array.from({ length: 41 }, (_, i) => {
    const along = (len * i) / 40
    const across = pos + jag(i)
    return vertical ? [across, along] : [along, across]
  })

const blob = (cx: number, cy: number, r: number, seed: number) =>
  'M' +
  Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2
    const rr = r * (1 + 0.16 * Math.sin(a * 5 + seed) + 0.09 * Math.sin(a * 11 + seed * 2))
    return `${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`
  }).join('L') +
  'Z'

const strip = (points: [number, number][], size: Size, color: string) => (
  <AbsoluteFill>
    <svg width={size.w} height={size.h} style={{ overflow: 'visible' }}>
      <polyline
        points={points.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={26}
        strokeLinejoin="round"
        style={{ filter: 'drop-shadow(8px 6px 8px rgba(40,20,0,0.45))' }}
      />
    </svg>
  </AbsoluteFill>
)

const LOOKS: Record<Exclude<(typeof TRANSITIONS)[number], 'none'>, (p: number, s: Size) => Look> = {
  paperWipe: (p, s) => {
    const x = -80 + (s.w + 160) * p
    return {
      entering: { clipPath: polygon([[-100, 0], [x, 0], [x - 40, s.h], [-100, s.h]]) },
      edge: <AbsoluteFill><div style={{ position: 'absolute', left: x - 90, top: -40, width: 90, height: s.h + 80, background: '#f3e6c8', transform: 'skewX(-2deg)', boxShadow: '0 0 30px rgba(40,20,0,0.45)' }} /></AbsoluteFill>,
    }
  },
  tornReveal: (p, s) => {
    const line = torn(-60 + (s.h + 120) * p, s.w, false)
    return { entering: { clipPath: polygon([[0, -100], [s.w, -100], ...[...line].reverse()]) }, edge: strip(line, s, '#fbf1da') }
  },
  paperFold: (p) => ({
    entering: { transform: `perspective(2200px) rotateY(${(1 - p) * -92}deg)`, transformOrigin: '0 50%', filter: `brightness(${0.6 + 0.4 * p})`, boxShadow: '30px 0 60px rgba(40,20,0,0.5)' },
  }),
  maskReveal: (p, s) => ({ entering: { clipPath: `circle(${p * Math.hypot(s.w, s.h) * 0.6}px at 50% 55%)` } }),
  shapeMorph: (p, s) => {
    // sao 8 cánh tròn dần khi lớn lên
    const r = p * Math.hypot(s.w, s.h) * 0.75
    const pts = Array.from({ length: 16 }, (_, i): [number, number] => {
      const a = (i / 16) * Math.PI * 2 + p * 1.5
      const k = i % 2 ? 0.45 + 0.55 * p : 1
      return [s.w / 2 + Math.cos(a) * r * k, s.h / 2 + Math.sin(a) * r * k]
    })
    return { entering: { clipPath: polygon(pts) }, edge: strip([...pts, pts[0]], s, '#d99a26') }
  },
  slide: (p) => ({ entering: { transform: `translateY(${(1 - p) * 100}%)`, boxShadow: '0 -20px 50px rgba(40,20,0,0.4)' }, exiting: { transform: `translateY(${-p * 25}%)` } }),
  zoom: (p) => ({ entering: { opacity: p, transform: `scale(${1.35 - 0.35 * p})` }, exiting: { transform: `scale(${1 + p * 0.6})` } }),
  parallax: (p) => ({
    entering: { transform: `translateX(${(1 - p) * 100}%)`, boxShadow: '-30px 0 60px rgba(40,20,0,0.45)' },
    exiting: { transform: `translateX(${-p * 35}%)`, filter: `brightness(${1 - 0.35 * p})` },
  }),
  inkReveal: (p, s) => {
    const R = Math.hypot(s.w, s.h)
    const spots = [[0.3, 0.4, 0.62, 0], [0.72, 0.62, 0.55, 0.12], [0.55, 0.2, 0.45, 0.22], [0.12, 0.85, 0.42, 0.3], [0.9, 0.12, 0.42, 0.34]]
    const d = spots.map(([x, y, r, delay], i) => {
      const k = Math.max(0, (p - delay) / (1 - delay))
      return k > 0 ? blob(x * s.w, y * s.h, R * r * k, i * 2.3) : ''
    }).join('')
    return { entering: { clipPath: d ? `path("${d}")` : 'circle(0px)' } }
  },
  collage: (p, s) => {
    const n = 6
    const d = Array.from({ length: n }, (_, i) => {
      const k = Math.min(1, Math.max(0, p * 1.6 - (i * 0.6) / n))
      const e = 1 - (1 - k) ** 3
      const y = (s.h * i) / n
      const x = i % 2 ? s.w * (1 - e) : -s.w * (1 - e)
      return `M${x - 2} ${y - 1}H${x + s.w + 2}V${y + s.h / n + 1}H${x - 2}Z`
    }).join('')
    return { entering: { clipPath: `path("${d}")` } }
  },
}

function Presentation({ children, presentationDirection, presentationProgress, passedProps }: Props) {
  const { width: w, height: h } = useVideoConfig()
  const look = LOOKS[passedProps.type as keyof typeof LOOKS](presentationProgress, { w, h })
  const entering = presentationDirection === 'entering'
  return (
    <AbsoluteFill>
      <AbsoluteFill style={entering ? look.entering : look.exiting}>{children}</AbsoluteFill>
      {entering && presentationProgress > 0 && presentationProgress < 1 && look.edge}
    </AbsoluteFill>
  )
}

export const presentation = (type: keyof typeof LOOKS): TransitionPresentation<Record<string, unknown>> => ({
  component: Presentation,
  props: { type },
})
