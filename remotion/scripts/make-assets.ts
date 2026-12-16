/**
 * Sinh toàn bộ asset hình phong cách giấy cắt vào public/assets.
 * Ngẫu nhiên có seed nên chạy lại cho ra đúng file cũ.
 * Mỗi nhóm (một nhân vật / background / đạo cụ) có thể đổi "biến thể" (public/assets/variants.json).
 * --only=<nhóm> chỉ ghi file của nhóm đó, không đụng file khác.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { LOOKS, lookOf, ROBES, storyCharacters, withVariant, type Look, type Part } from './character-specs'
import { loadDesign, type Design, type Shape } from './design-spec'
import {
  bounds, CANVAS, creatureFile, environmentFile, LAYERS, propFile, readDrawing,
  type Creature, type CreaturePart, type EnvironmentDrawing, type PropDrawing,
} from './drawing'
import { registry } from './library-lib'

const OUT = 'public/assets'
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const j = (a: number) => (rnd() - 0.5) * 2 * a

type P = [number, number]

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
const variants: Record<string, number> = existsSync(`${OUT}/variants.json`)
  ? JSON.parse(readFileSync(`${OUT}/variants.json`, 'utf8'))
  : {}
let writing = true

function group(name: string, draw: (variant: number) => void) {
  const variant = variants[name] ?? 0
  const allowed = !only || only === name
  writing = allowed && !variant
  draw(0) // luôn chạy bản gốc để dãy ngẫu nhiên của các nhóm sau không đổi
  if (variant) {
    const after = seed
    seed = seedOf(`${name}#${variant}`)
    writing = allowed
    draw(variant)
    seed = after
  }
  writing = !only
}
const seedOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1
const pick = <T,>(list: T[], variant: number, original: T): T => (variant ? list[(variant - 1) % list.length] : original)

/** Đa giác viền giấy không đều: chia nhỏ cạnh rồi xê dịch từng điểm. */
function rough(pts: P[], amp = 3, step = 22) {
  const out: P[] = []
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length]
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step))
    for (let k = 0; k < n; k++) out.push([x1 + ((x2 - x1) * k) / n + j(amp), y1 + ((y2 - y1) * k) / n + j(amp)])
  })
  return 'M' + out.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z'
}

const oval = (cx: number, cy: number, rx: number, ry: number, n = 28): P[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P
  })

/** Một mảnh giấy: bóng đổ + viền trắng kem + màu + đốm màu nước. */
function paper(pts: P[], fill: string, opt: { amp?: number; edge?: boolean; shadow?: boolean } = {}) {
  const { amp = 2.5, edge = true, shadow = true } = opt
  const d = rough(pts, amp)
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const id = `c${Math.floor(rnd() * 1e9).toString(36)}`
  const blots = Array.from({ length: 5 }, () => {
    const light = rnd() > 0.5
    return `<ellipse cx="${x0 + rnd() * (x1 - x0)}" cy="${y0 + rnd() * (y1 - y0)}" rx="${(x1 - x0) * (0.1 + rnd() * 0.22)}" ry="${(y1 - y0) * (0.08 + rnd() * 0.18)}" fill="${light ? '#fff6dc' : '#4a2c17'}" opacity="${light ? 0.13 : 0.08}"/>`
  }).join('')
  return (
    (shadow ? `<path d="${d}" fill="#2b170a" opacity=".22" transform="translate(5 7)"/>` : '') +
    `<path d="${d}" fill="${fill}"${edge ? ' stroke="#fbf1da" stroke-width="3" stroke-linejoin="round"' : ''}/>` +
    `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${blots}</g>`
  )
}

const stroke = (d: string, color: string, w: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`

function save(path: string, w: number, h: number, body: string, x = 0, y = 0) {
  if (!writing) return
  const full = `${OUT}/${path}`
  mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true })
  writeFileSync(full, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`)
}

/* ---------------------------------------------------------------- nhân vật */

const INK = '#3a2416'

/** Đường đi qua các điểm; smooth thì bo cong qua trung điểm. */
function path(c: number[], smooth: boolean) {
  const p = Array.from({ length: Math.floor(c.length / 2) }, (_, i) => [c[i * 2], c[i * 2 + 1]])
  if (!smooth || p.length < 3) return 'M' + p.map(([x, y]) => `${x} ${y}`).join('L')
  const mid = p.slice(1, -2).map(([x, y], i) => `Q${x} ${y} ${(x + p[i + 2][0]) / 2} ${(y + p[i + 2][1]) / 2}`)
  const [a, b] = p.slice(-2)
  return `M${p[0][0]} ${p[0][1]}${mid.join('')}Q${a[0]} ${a[1]} ${b[0]} ${b[1]}`
}

const draw = (shapes: Shape[]) =>
  shapes.map((s) => {
    if (s.type === 'line') return stroke(path(s.points, s.smooth), s.color, s.width)
    const pts: P[] = s.type === 'oval'
      ? oval(s.cx, s.cy, s.rx, s.ry)
      : Array.from({ length: Math.floor(s.points.length / 2) }, (_, i) => [s.points[i * 2], s.points[i * 2 + 1]])
    return paper(pts, s.fill, { edge: s.edge, shadow: s.shadow, amp: s.edge ? 2.5 : 1.2 })
  }).join('')

const PART_FILES: Record<Part, [string, number, number]> = {
  body: ['body', 220, 240],
  leg: ['leg', 80, 170],
  upperArm: ['upper-arm', 80, 130],
  forearm: ['forearm', 80, 150],
  head: ['head', 220, 230],
  hat: ['hat', 220, 110],
  beard: ['beard', 140, 110],
  handL: ['hand-left', 160, 260],
  handR: ['hand-right', 160, 260],
  glasses: ['glasses', 160, 60],
  back: ['back', 300, 220],
}

/** Ghi đè những mảnh đã sửa. Mỗi mảnh có seed riêng: sửa mảnh này không làm mảnh khác đổi viền. */
function designedParts(id: string, design: Design, legH: number) {
  const after = seed
  for (const [part, shapes] of Object.entries(design.parts) as [Part, Shape[]][]) {
    if (!shapes.length) continue
    const [file, w, h] = PART_FILES[part]
    seed = seedOf(`${id}:${part}`)
    if (part === 'leg')
      save(`characters/${id}/leg.svg`, w, legH + 20, `<g transform="scale(1 ${((legH + 20) / h).toFixed(3)})">${draw(shapes)}</g>`)
    else save(`characters/${id}/${file}.svg`, w, h, draw(shapes))
  }
  // mũ bị bỏ: ghi file rỗng
  if (design.parts.hat?.length === 0) save(`characters/${id}/hat.svg`, 220, 110, '')
  seed = after
}

function originalBody(dir: string, look: Look, legH: number) {

  save(`${dir}/leg.svg`, 80, legH + 20,
    paper([[18, 10], [62, 10], [56, legH - 14], [28, legH - 14]], look.pants) +
    paper([[22, legH - 24], [58, legH - 24], [74, legH + 10], [20, legH + 10]], '#4a3020'))

  save(`${dir}/body.svg`, 220, 240,
    paper([[62, 16], [158, 16], [184, 100], [200, 222], [110, 232], [20, 222], [36, 100]], look.robe) +
    paper([[84, 16], [136, 16], [110, 76]], look.trim, { shadow: false }) +
    stroke('M110 76 Q114 140 108 228', look.trim, 7) +
    paper([[38, 138], [182, 134], [186, 160], [34, 164]], look.trim, { amp: 1.5 }))

  save(`${dir}/upper-arm.svg`, 80, 130, paper([[20, 8], [60, 8], [66, 112], [14, 112]], look.robe))
  save(`${dir}/forearm.svg`, 80, 150,
    paper(oval(40, 112, 19, 21), look.skin) +
    paper([[16, 6], [64, 6], [70, 90], [10, 90]], look.robe) +
    paper([[9, 80], [71, 80], [70, 96], [10, 96]], look.trim, { shadow: false, amp: 1.2 }))

  // đầu 220x230, khớp cổ ở (110,205)
  save(`${dir}/head.svg`, 220, 230,
    paper(oval(34, 122, 17, 24), look.skin) +
    paper(oval(186, 122, 17, 24), look.skin) +
    paper(oval(110, 118, 78, 88), look.skin) +
    `<ellipse cx="68" cy="146" rx="17" ry="11" fill="#c4563a" opacity=".3"/>` +
    `<ellipse cx="152" cy="146" rx="17" ry="11" fill="#c4563a" opacity=".3"/>` +
    stroke('M112 118 Q126 144 108 148', '#9a5b3c', 5))

  const hat =
    look.hat === 'khan'
      ? paper([[30, 88], [36, 40], [78, 14], [142, 14], [184, 40], [190, 88], [110, 62]], look.trim) +
        stroke('M42 54 Q110 24 178 54', '#fbf1da', 4)
      : look.hat === 'non'
        ? paper([[110, 4], [214, 92], [110, 78], [6, 92]], '#d9b36c') +
          stroke('M40 76 Q110 50 180 76M70 52 Q110 38 150 52', '#8a6432', 3)
        : paper(oval(110, 62, 80, 36), look.hair) + paper(oval(110, 22, 26, 22), look.hair) +
          paper([[86, 34], [134, 34], [132, 46], [88, 46]], '#b5432f')
  save(`${dir}/hat.svg`, 220, 110, hat)

  if (look.beard) {
    save(`${dir}/beard.svg`, 140, 110,
      paper([[26, 8], [70, 20], [114, 8], [96, 66], [70, 104], [44, 66]], look.beard, { amp: 4 }))
  }
}

/** mắt mở: một mắt, tâm (x, 25) */
const sighted = (x: number): Record<string, string> => ({
  open: `<ellipse cx="${x}" cy="25" rx="11" ry="14" fill="${INK}"/><circle cx="${x + 4}" cy="20" r="4" fill="#fff"/>`,
  closed: stroke(`M${x - 13} 26 Q${x} 33 ${x + 13} 26`, INK, 6),
  happy: stroke(`M${x - 13} 31 Q${x} 14 ${x + 13} 31`, INK, 6),
  wide: `<circle cx="${x}" cy="25" r="18" fill="#fff" stroke="${INK}" stroke-width="4"/><circle cx="${x}" cy="25" r="8" fill="${INK}"/>`,
})

const MOUTHS: Record<string, string> = {
  closed: stroke('M26 22 Q40 26 54 22', INK, 5),
  small: `<ellipse cx="40" cy="24" rx="11" ry="7" fill="#7a2a1e" stroke="${INK}" stroke-width="3"/>`,
  open: `<ellipse cx="40" cy="25" rx="16" ry="13" fill="#7a2a1e" stroke="${INK}" stroke-width="3"/><ellipse cx="40" cy="32" rx="9" ry="5" fill="#e08a72"/>`,
  wide: `<path d="M16 14 Q40 8 64 14 Q58 46 40 46 Q22 46 16 14Z" fill="#7a2a1e" stroke="${INK}" stroke-width="3"/><path d="M26 39 Q40 30 54 39 Q40 47 26 39Z" fill="#e08a72"/>`,
  smile: stroke('M18 16 Q40 40 62 16', INK, 6),
  frown: stroke('M22 32 Q40 14 58 32', INK, 6),
  o: `<circle cx="40" cy="25" r="11" fill="#7a2a1e" stroke="${INK}" stroke-width="4"/>`,
}

function character(id: string, look: Look, design?: Design) {
  const dir = `characters/${id}`
  const legH = Math.round(150 * (design?.legScale ?? look.height ?? 1))
  originalBody(dir, look, legH)
  if (design) designedParts(id, design, legH)
  const blind = design?.blind ?? look.blind
  const hasBeard = design?.parts.beard ? design.parts.beard.length > 0 : !!look.beard
  const browColor = design?.browColor ?? look.beard ?? look.hair
  const has = (part: Part) => !!design?.parts[part]?.length

  // mắt: khung 140x50, tâm hai mắt (35,25) và (105,25)
  const eyes = (inner: (x: number) => string) => inner(35) + inner(105)
  const variants: Record<string, string> = blind
    ? {
        open: eyes((x) => stroke(`M${x - 15} 24 Q${x} 34 ${x + 15} 24`, INK, 6)),
        closed: eyes((x) => stroke(`M${x - 15} 28 L${x + 15} 28`, INK, 6)),
        happy: eyes((x) => stroke(`M${x - 15} 31 Q${x} 16 ${x + 15} 31`, INK, 6)),
        wide: eyes((x) => stroke(`M${x - 17} 22 Q${x} 40 ${x + 17} 22`, INK, 7)),
      }
    : Object.fromEntries(Object.keys(sighted(0)).map((name) => [name, eyes((x) => sighted(x)[name])]))
  for (const [name, body] of Object.entries(variants)) save(`${dir}/eyes/${name}.svg`, 140, 50, body)

  save(`${dir}/brow.svg`, 60, 24, stroke('M8 16 Q30 6 52 14', browColor, 9))

  for (const [name, body] of Object.entries(MOUTHS)) save(`${dir}/mouth/${name}.svg`, 80, 50, body)

  const variantsOf = (folder: string, names: string[]) =>
    Object.fromEntries(names.map((n) => [n, `${folder}/${n}.svg`]))

  const hip = -legH + 4
  const rig = {
    parts: [
      // thân là gốc; attach của gốc tính từ điểm chân chạm đất
      { id: 'body', file: 'body.svg', parent: null, attach: [0, hip], pivot: [110, 220], size: [220, 240], z: 3 },
      { id: 'legL', file: 'leg.svg', parent: null, attach: [-36, hip - 10], pivot: [40, 14], size: [80, legH + 20], z: 1 },
      { id: 'legR', file: 'leg.svg', parent: null, attach: [36, hip - 10], pivot: [40, 14], size: [80, legH + 20], z: 1 },
      { id: 'armL', file: 'upper-arm.svg', parent: 'body', attach: [62, 42], pivot: [40, 18], size: [80, 130], z: 4 },
      { id: 'armR', file: 'upper-arm.svg', parent: 'body', attach: [158, 42], pivot: [40, 18], size: [80, 130], z: 4 },
      { id: 'foreL', file: 'forearm.svg', parent: 'armL', attach: [40, 100], pivot: [40, 14], size: [80, 150], z: 5 },
      { id: 'foreR', file: 'forearm.svg', parent: 'armR', attach: [40, 100], pivot: [40, 14], size: [80, 150], z: 5 },
      { id: 'head', file: 'head.svg', parent: 'body', attach: [110, 30], pivot: [110, 196], size: [220, 230], z: 6 },
      { id: 'eyes', variants: variantsOf('eyes', Object.keys(variants)), parent: 'head', attach: [110, 112], pivot: [70, 25], size: [140, 50], z: 7 },
      { id: 'browL', file: 'brow.svg', parent: 'head', attach: [75, 82], pivot: [30, 12], size: [60, 24], z: 7 },
      { id: 'browR', file: 'brow.svg', parent: 'head', attach: [145, 82], pivot: [30, 12], size: [60, 24], z: 7 },
      ...(hasBeard ? [{ id: 'beard', file: 'beard.svg', parent: 'head', attach: [110, 164], pivot: [70, 14], size: [140, 110], z: 8 }] : []),
      // phụ kiện: đồ sau lưng nằm dưới thân (z âm), đồ cầm tay đi theo cẳng tay
      ...(has('back') ? [{ id: 'back', file: 'back.svg', parent: 'body', attach: [110, 90], pivot: [150, 90], size: [300, 220], z: -1 }] : []),
      ...(has('glasses') ? [{ id: 'glasses', file: 'glasses.svg', parent: 'head', attach: [110, 112], pivot: [80, 30], size: [160, 60], z: 8 }] : []),
      ...(has('handL') ? [{ id: 'handL', file: 'hand-left.svg', parent: 'foreL', attach: [40, 112], pivot: [80, 90], size: [160, 260], z: 6 }] : []),
      ...(has('handR') ? [{ id: 'handR', file: 'hand-right.svg', parent: 'foreR', attach: [40, 112], pivot: [80, 90], size: [160, 260], z: 6 }] : []),
      { id: 'mouth', variants: variantsOf('mouth', Object.keys(MOUTHS)), parent: 'head', attach: [110, 172], pivot: [40, 25], size: [80, 50], z: 9 },
      { id: 'hat', file: 'hat.svg', parent: 'head', attach: [110, 62], pivot: [110, 74], size: [220, 110], z: 10 },
    ],
  }
  if (writing) writeFileSync(`${OUT}/${dir}/rig.json`, JSON.stringify(rig, null, 2))
}

const person = (id: string, look: Look) => {
  const design = loadDesign(id)
  group(`character-${id}`, (v) => character(id, withVariant(look, v), design ?? undefined))
}
for (const [id, look] of Object.entries(LOOKS)) person(id, look)
// nhân vật theo truyện dùng seed riêng, không làm đổi dãy ngẫu nhiên của các nhóm sau
for (const id of storyCharacters()) {
  const after = seed
  seed = seedOf(id)
  person(id, lookOf(id)!)
  seed = after
}

/* ------------------------------------------------------------------ đạo cụ */

group('prop-elephant', (v) => {
  const [G, GD] = pick([['#9a8f86', '#80756d'], ['#7f8792', '#676f7a'], ['#a3927f', '#8a7a69']], v, ['#8e8578', '#776e63'])
  // voi ghép từ: thân, đầu, tai, vòi, ngà (mỗi mảnh một file để cử động riêng)
  save('props/elephant/body.svg', 760, 560,
    [[150, 330], [260, 350], [520, 350], [630, 330]].map(([x, y]) =>
      paper([[x - 52, y], [x + 52, y], [x + 46, 535], [x - 46, 535]], GD) +
      [-24, 4, 30].map((d) => `<ellipse cx="${x + d}" cy="528" rx="11" ry="8" fill="#e9ddc4"/>`).join('')).join('') +
    stroke('M690 220 Q752 290 724 390', GD, 16) + paper(oval(724, 400, 16, 30), '#4a3a30') +
    paper(oval(400, 260, 320, 190, 44), G, { amp: 4 }))
  save('props/elephant/head.svg', 380, 400,
    paper(oval(200, 180, 150, 160, 36), G, { amp: 3 }) +
    `<circle cx="142" cy="138" r="13" fill="#2b1c14"/><circle cx="146" cy="134" r="4" fill="#fff"/>` +
    stroke('M112 108 Q142 92 172 108', GD, 8))
  save('props/elephant/ear.svg', 300, 360,
    paper([[60, 30], [190, 20], [280, 110], [270, 260], [190, 340], [90, 310], [30, 190]], GD, { amp: 5 }) +
    paper([[90, 70], [180, 62], [240, 130], [232, 240], [176, 296], [108, 272], [66, 180]], '#b98d80', { shadow: false }))
  save('props/elephant/trunk.svg', 240, 420,
    paper([[96, 10], [200, 20], [178, 160], [150, 270], [150, 340], [196, 372], [214, 340], [232, 356], [206, 404], [140, 408], [92, 360], [84, 260], [100, 150]], G, { amp: 2 }) +
    [110, 160, 210, 260, 310].map((y) => stroke(`M${112 - (y - 110) / 14} ${y} Q140 ${y + 14} ${170 - (y - 110) / 6} ${y}`, GD, 5)).join(''))
  save('props/elephant/tusk.svg', 200, 220,
    paper([[20, 10], [62, 16], [88, 100], [128, 152], [190, 168], [140, 196], [76, 172], [36, 100]], '#e6d3a0', { amp: 1.5 }))
})

group('prop-tree', (v) => {
  const leaves = pick([['#8a6a2f', '#a5813a', '#6f5426', '#b8934a'], ['#2f6b50', '#40805f', '#245540', '#4f9170'], ['#a8552f', '#c06a3a', '#8a4024', '#d08046']], v, ['#4f6138', '#5f7444', '#425232', '#6d8350'])
  save('props/tree.svg', 420, 620,
    paper([[180, 260], [240, 260], [262, 610], [160, 610]], '#6b4428') +
    stroke('M205 340 Q140 280 110 250M220 390 Q290 330 320 280', '#6b4428', 22) +
    [[210, 140, 170, 130, leaves[0]], [110, 230, 100, 80, leaves[1]], [318, 236, 96, 82, leaves[2]], [230, 100, 110, 80, leaves[3]]]
      .map(([x, y, rx, ry, c]) => paper(oval(x as number, y as number, rx as number, ry as number), c as string, { amp: 9 })).join(''))
})

group('prop-basket', (v) => {
  save('props/basket.svg', 150, 120,
    stroke('M28 56 Q75 -14 122 56', '#8a6432', 10) +
    paper([[12, 48], [138, 48], [120, 112], [30, 112]], pick(['#8f6b3a', '#c9a15a', '#a85a3a'], v, '#b98a46')) +
    stroke('M22 68 H128M27 88 H123M50 52 L58 108M100 52 L92 108', '#7a5528', 4))
})

/* -------------------------------------------------------------- môi trường */

const hills = (w: number, base: number, amp: number, freq: number, fill: string, h: number) => {
  const pts: P[] = []
  for (let x = 0; x <= w; x += 120) pts.push([x, base + Math.sin(x * freq) * amp + j(amp * 0.25)])
  pts.push([w, h], [0, h])
  return paper(pts, fill, { amp: 4 })
}

group('environment-village', (v) => {
  save('env/sky.svg', 2400, 1300,
    `<rect width="2400" height="1300" fill="#f1dfb8"/>` +
    [0, 1, 2, 3, 4].map((i) => paper([[-20, i * 130 - 30], [2420, i * 130 - 50], [2420, i * 130 + 110], [-20, i * 130 + 130]],
      ['#e9cf9d', '#edd6a8', '#f0ddb4', '#f2e2bd', '#f4e7c6'][i], { edge: false, shadow: false, amp: 14 })).join(''))
  save('env/sun.svg', 260, 260, paper(oval(130, 130, 104, 104), '#d9702f') + paper(oval(130, 130, 74, 74), '#e99a3c', { shadow: false }))
  save('env/cloud.svg', 420, 170,
    [[120, 100, 100, 46], [220, 76, 110, 62], [316, 104, 90, 42]].map(([x, y, rx, ry]) => paper(oval(x, y, rx, ry), '#fbf3df', { amp: 4 })).join(''))
  save('env/mountains.svg', 2600, 620, hills(2600, 250, 150, 0.0062 + v * 0.0009, '#9aa386', 620))
  save('env/hills.svg', 2600, 520, hills(2600, 190, 90, 0.0048 + v * 0.0011, '#7d8a5c', 520))

  const house = (x: number, y: number, s: number) =>
    paper([[x, y], [x + 260 * s, y], [x + 260 * s, y + 170 * s], [x, y + 170 * s]], '#e4c48f') +
    paper([[x - 50 * s, y + 8], [x + 40 * s, y - 100 * s], [x + 220 * s, y - 100 * s], [x + 310 * s, y + 8]], pick(['#55693f', '#8a5a2f', '#3f5a73'], v, '#a8452f')) +
    paper([[x + 40 * s, y + 70 * s], [x + 100 * s, y + 70 * s], [x + 100 * s, y + 170 * s], [x + 40 * s, y + 170 * s]], '#6b4428') +
    paper([[x + 150 * s, y + 55 * s], [x + 220 * s, y + 55 * s], [x + 220 * s, y + 110 * s], [x + 150 * s, y + 110 * s]], '#4a3020')

  const bamboo = (x: number) =>
    Array.from({ length: 4 }, (_, i) => {
      const bx = x + i * 34 + j(10)
      const top = 40 + j(40)
      const lean = j(30)
      return stroke(`M${bx} 440 Q${bx + lean / 2} 250 ${bx + lean} ${top}`, '#6f7d3f', 13) +
        Array.from({ length: 5 }, (_, n) => {
          const ly = top + n * 42
          const d = n % 2 ? 1 : -1
          return paper([[bx + lean, ly], [bx + lean + d * 34, ly - 16], [bx + lean + d * 78, ly + 4], [bx + lean + d * 32, ly + 8]], '#5f7444', { edge: false, amp: 1.5 })
        }).join('')
    }).join('')

  save('env/village.svg', 2600, 480, bamboo(40) + house(280, 260, 1) + bamboo(690) + house(1780, 290, 0.85) + bamboo(2200))
  save('env/ground.svg', 2600, 460,
    paper([[0, 40], [650, 18], [1300, 46], [1950, 16], [2600, 40], [2600, 460], [0, 460]], '#c99a5b', { amp: 5 }) +
    paper([[260, 210], [1000, 170], [1900, 196], [2320, 260], [1500, 320], [600, 300]], '#d6ab6c', { shadow: false, amp: 8 }) +
    Array.from({ length: 70 }, () => paper(oval(rnd() * 2600, 90 + rnd() * 350, 5 + rnd() * 10, 3 + rnd() * 5, 8), '#a67a42', { edge: false, shadow: false, amp: 1 })).join(''))

  const tuft = (x: number, s: number) =>
    Array.from({ length: 9 }, (_, i) => {
      const a = (i - 4) * 18 * s
      return paper([[x + i * 12 * s - 40 * s, 260], [x + a * 1.6, 260 - (150 + rnd() * 90) * s], [x + i * 12 * s - 20 * s, 260]],
        i % 2 ? '#4f6138' : '#3f4f2c', { amp: 2 })
    }).join('')
  save('env/foreground-left.svg', 620, 270, tuft(130, 1.05) + tuft(300, 0.7) + tuft(420, 0.45))
  save('env/foreground-right.svg', 620, 270, tuft(490, 1.05) + tuft(330, 0.7) + tuft(200, 0.45))
  save('env/leaf.svg', 40, 24, paper([[3, 12], [16, 3], [37, 11], [18, 21]], '#b5662f', { edge: false, amp: 1 }))
})

group('environment-paper', (v) => {
  const [hill, field] = pick([['#55693f', '#3f5a73'], ['#8a6a2f', '#a8452f'], ['#2f6b63', '#6b3d5a']], v, ['#a8452f', '#55693f'])
  save('env/backdrop.svg', 2400, 1300,
    `<rect width="2400" height="1300" fill="#e8d3a6"/>` +
    paper([[240, 160], [2160, 130], [2190, 1130], [220, 1160]], '#f6ead0', { amp: 9 }) +
    paper([[-40, 1000], [700, 880], [1500, 1060], [2440, 920], [2440, 1340], [-40, 1340]], hill, { amp: 9 }) +
    paper([[-40, 1120], [900, 1040], [1700, 1180], [2440, 1080], [2440, 1340], [-40, 1340]], field, { amp: 9 }) +
    paper(oval(2030, 220, 120, 120), '#d99a26', { amp: 5 }))
})

/* ----------------------------------------- kho chung: hình do Claude vẽ */

/** cha của từng mảnh con vật; rỗng = gốc (đứng trên mặt đất) */
const PARENT: Record<CreaturePart, CreaturePart | ''> = {
  body: '', legL: '', legR: '', head: 'body', armL: 'body', armR: 'body', foreL: 'armL', foreR: 'armR',
  tail: 'body', back: 'body', hat: 'head', beard: 'head',
}

function creature(id: string, c: Creature) {
  const dir = `characters/${id}`
  const has = new Set(c.parts.map((p) => p.id))
  const boxes = Object.fromEntries(c.parts.map((p) => [p.id, bounds(p.shapes)]))
  const parentOf = (part: CreaturePart): CreaturePart | null => {
    const wanted = PARENT[part]
    return !wanted ? null : has.has(wanted) ? wanted : 'body'
  }
  /** attach tính từ góc ảnh của cha; mảnh gốc tính từ mặt đất */
  const attach = (parent: CreaturePart | null, x: number, y: number) =>
    parent ? [x - boxes[parent].x, y - boxes[parent].y] : [x, y]

  const parts: Record<string, unknown>[] = c.parts.map((p) => {
    seed = seedOf(`${id}:${p.id}`)
    const box = boxes[p.id]
    save(`${dir}/${p.id}.svg`, box.w, box.h, draw(p.shapes), box.x, box.y)
    const parent = parentOf(p.id)
    return {
      id: p.id, file: `${p.id}.svg`, parent, attach: attach(parent, p.pivot.x, p.pivot.y),
      pivot: [p.pivot.x - box.x, p.pivot.y - box.y], size: [box.w, box.h], z: p.z,
    }
  })

  const face: CreaturePart = has.has('head') ? 'head' : 'body'
  const top = 30 + Math.max(...c.parts.map((p) => p.z))
  /** một phần mặt: vẽ theo toạ độ chung, khung bao quanh tâm */
  const feature = (name: 'eyes' | 'mouth', cx: number, cy: number, w: number, h: number, variants: Record<string, string>) => {
    const [x, y] = [Math.floor(cx - w / 2), Math.floor(cy - h / 2)]
    for (const [variant, body] of Object.entries(variants)) save(`${dir}/${name}/${variant}.svg`, Math.ceil(w), Math.ceil(h), body, x, y)
    parts.push({
      id: name, variants: Object.fromEntries(Object.keys(variants).map((v) => [v, `${name}/${v}.svg`])),
      parent: face, attach: attach(face, cx, cy), pivot: [cx - x, cy - y], size: [Math.ceil(w), Math.ceil(h)], z: top,
    })
  }
  if (c.eyes.length) {
    const s = c.eyeSize / 14
    const xs = c.eyes.map((e) => e.x)
    const ys = c.eyes.map((e) => e.y)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const variants = Object.fromEntries(
      Object.keys(sighted(0)).map((name) => [
        name,
        c.eyes.map((e) => `<g transform="translate(${e.x} ${e.y}) scale(${s}) translate(0 -25)">${sighted(0)[name]}</g>`).join(''),
      ]),
    )
    feature('eyes', cx, cy, Math.max(...xs) - Math.min(...xs) + 50 * s, Math.max(...ys) - Math.min(...ys) + 50 * s, variants)
  }
  const m = c.mouth
  const k = m.width / 40
  feature('mouth', m.x, m.y, 80 * k, 56 * k, Object.fromEntries(
    Object.entries(MOUTHS).map(([name, body]) => [name, `<g transform="translate(${m.x} ${m.y}) scale(${k}) translate(-40 -25)">${body}</g>`]),
  ))

  const all = bounds(c.parts.flatMap((p) => p.shapes))
  if (writing) writeFileSync(`${OUT}/${dir}/rig.json`, JSON.stringify({ bounds: all, parts }, null, 2))
}

function made(name: string, render: () => void) {
  const after = seed
  seed = seedOf(name)
  writing = !only || only === name
  render()
  writing = !only
  seed = after
}

const entries = registry()
for (const [id, entry] of Object.entries(entries.characters)) {
  const drawing = entry.kind === 'creature' ? readDrawing<Creature>(creatureFile(id)) : null
  if (drawing) made(`character-${id}`, () => creature(id, drawing))
}
for (const id of Object.keys(entries.environments)) {
  const drawing = readDrawing<EnvironmentDrawing>(environmentFile(id))
  if (drawing)
    made(`environment-${id}`, () => {
      for (const layer of LAYERS)
        if (drawing[layer].length) save(`env/${id}/${layer}.svg`, CANVAS.width, CANVAS.height, draw(drawing[layer]), CANVAS.x, CANVAS.y)
    })
}
for (const id of Object.keys(entries.props)) {
  const drawing = readDrawing<PropDrawing>(propFile(id))
  if (drawing)
    made(`prop-${id}`, () => {
      const box = bounds(drawing.shapes)
      save(`props/${id}/prop.svg`, box.w, box.h, draw(drawing.shapes), box.x, box.y)
    })
}

/* ----------------------------------------------------- texture giấy (PNG) */

function png(path: string, size: number) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    let c = 0xffffffff
    for (const b of body) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4)
    return out
  }
  // ảnh xám: hạt mịn + mảng loang + sợi giấy
  const px = new Float32Array(size * size).map(() => 244 + j(11))
  for (let f = 0; f < 700; f++) {
    let x = rnd() * size
    let y = rnd() * size
    const a = rnd() * Math.PI * 2
    for (let t = 0; t < 14; t++) {
      x += Math.cos(a) + j(0.5)
      y += Math.sin(a) + j(0.5)
      px[((Math.floor(y) + size) % size) * size + ((Math.floor(x) + size) % size)] -= 16
    }
  }
  const raw = Buffer.alloc((size + 1) * size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const blotch = Math.sin((x / size) * Math.PI * 4) * Math.sin((y / size) * Math.PI * 6) * 4
      raw[y * (size + 1) + 1 + x] = Math.max(0, Math.min(255, px[y * size + x] + blotch))
    }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head[8] = 8
  mkdirSync(`${OUT}/textures`, { recursive: true })
  writeFileSync(`${OUT}/${path}`, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]))
}
if (!only) png('textures/paper.png', 512)

console.log('Đã sinh asset vào', OUT)
