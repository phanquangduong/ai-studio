/**
 * Màu và phong cách riêng của từng dự án (projects/<id>/theme.json).
 * Hình gốc trong public/assets dùng chung và không bị sửa: dự án có tuỳ chỉnh được render từ một bản sao
 * của public/ (out/theme/<id>/public) trong đó các file SVG đã đổi màu / phong cách.
 */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { ENVIRONMENTS } from '../src/environments/library'
import { PROP_FILES } from '../src/engine/propFiles'
import { usedCharacters } from '../src/engine/validate'
import type { Project } from '../src/schema'
import { partName } from './color-info'

export const STYLES = ['giay', 'phang', 'muc', 'ni', 'niphong', 'pastel'] as const
export type Style = (typeof STYLES)[number]
/** Khoá nhóm màu của bối cảnh và đạo cụ; các khoá còn lại là mã nhân vật. */
export const SCENERY = 'scenery'

const hex = z.string().regex(/^#[0-9a-f]{6}$/)
export const themeSchema = z.strictObject({
  styles: z.strictObject({ characters: z.enum(STYLES), scenery: z.enum(STYLES) }),
  /** nhóm → { màu gốc: màu mới } */
  colors: z.record(z.string(), z.record(hex, hex)),
})
export type Theme = z.infer<typeof themeSchema>
export const DEFAULT_THEME: Theme = { styles: { characters: 'giay', scenery: 'giay' }, colors: {} }

const themeFile = (id: string) => `projects/${id}/theme.json`
export const loadTheme = (id: string): Theme =>
  existsSync(themeFile(id)) ? themeSchema.parse(JSON.parse(readFileSync(themeFile(id), 'utf8'))) : DEFAULT_THEME
export const saveTheme = (id: string, theme: Theme) => writeFileSync(themeFile(id), JSON.stringify(theme, null, 2) + '\n')

/** Phần tuỳ chỉnh ảnh hưởng tới một nhóm; rỗng nếu vẫn như gốc (để vân tay ảnh đã duyệt không đổi). */
export function themeKey(theme: Theme, group: string): string {
  const style = group === SCENERY ? theme.styles.scenery : theme.styles.characters
  const colors = Object.entries(theme.colors[group] ?? {}).filter(([from, to]) => from !== to).sort()
  return style === 'giay' && !colors.length ? '' : JSON.stringify([style, colors])
}
export const projectThemeKey = (theme: Theme, project: Project) =>
  [...usedCharacters(project), SCENERY].map((g) => themeKey(theme, g)).join('')

/** File SVG của một nhóm màu, gồm cả mắt và miệng của nhân vật. */
function filesOf(group: string, project: Project): string[] {
  if (group !== SCENERY) {
    const dir = `assets/characters/${group}`
    if (!existsSync(`public/${dir}`)) return []
    return readdirSync(`public/${dir}`, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.svg'))
      .map((f) => `${dir}/${f.replaceAll('\\', '/')}`)
  }
  const files = project.scenes.flatMap((s) => [
    ...(ENVIRONMENTS[s.environment]?.layers.map((l) => l.asset) ?? []),
    ...(ENVIRONMENTS[s.environment]?.leaves ? ['assets/env/leaf.svg'] : []),
    ...s.props.flatMap((p) => PROP_FILES[p.asset] ?? []),
  ])
  return [...new Set(files)].filter((f) => f.endsWith('.svg') && existsSync(`public/${f}`))
}

/** màu của bóng đổ và đốm màu nước: thuộc về chất liệu, không đưa vào bảng màu */
const MATERIAL = new Set(['#fff6dc', '#4a2c17', '#2b170a'])
const colorsIn = (svg: string) =>
  [...svg.matchAll(/="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1].toLowerCase()).filter((c) => !MATERIAL.has(c))
const byCount = (count: Map<string, number>) => [...count].sort((a, b) => b[1] - a[1]).map(([key]) => key)
const bump = (count: Map<string, number>, key: string, by = 1) => count.set(key, (count.get(key) ?? 0) + by)

/** màu dùng chung, gọi theo công dụng thay vì theo bộ phận */
const SHARED: Record<string, string> = { '#fbf1da': 'Viền giấy', '#3a2416': 'Nét vẽ' }

/** Màu đang dùng trong hình gốc của một nhóm, kèm bộ phận dùng nó. `roles`: tên gọi riêng (áo, quần, da...). */
export function paletteOf(group: string, project: Project, roles: Record<string, string> = {}) {
  const count = new Map<string, number>()
  const parts = new Map<string, Map<string, number>>()
  for (const file of filesOf(group, project))
    for (const c of colorsIn(readFileSync(`public/${file}`, 'utf8'))) {
      bump(count, c)
      if (!parts.has(c)) parts.set(c, new Map())
      bump(parts.get(c)!, partName(file))
    }
  // màu có tên riêng (áo, quần, da...) đứng trước
  const order = byCount(count).sort((a, b) => Number(!roles[a]) - Number(!roles[b]))
  return order.map((hex) => {
    const uses = byCount(parts.get(hex)!)
    const where = uses.length > 2 ? `${uses.slice(0, 2).join(', ')}…` : uses.join(', ')
    return { hex, use: roles[hex] ?? SHARED[hex] ?? where, parts: uses.join(', ') }
  })
}

/** Vài màu chính (sau khi đổi màu / phong cách) của một số mảnh nhân vật, để hiện cạnh mô tả. */
export function partColors(character: string, parts: string[], theme: Theme): string[] {
  const count = new Map<string, number>()
  for (const part of parts) {
    const file = `public/assets/characters/${character}/${part}.svg`
    if (!existsSync(file)) continue
    const svg = restyle(readFileSync(file, 'utf8'), theme.styles.characters, theme.colors[character] ?? {})
    for (const c of colorsIn(svg)) if (!(c in SHARED)) bump(count, c)
  }
  return byCount(count).slice(0, 4)
}

const EDGE = / stroke="#fbf1da" stroke-width="3" stroke-linejoin="round"/g
const SHADOW = /<path d="[^"]*" fill="#2b170a" opacity="\.22" transform="translate\(5 7\)"\/>/g
const BLOTS = /<clipPath id="[^"]*"><path d="[^"]*"\/><\/clipPath><g clip-path="url\(#[^)]*\)">(<ellipse [^>]*\/>)*<\/g>/g

const pastel = (color: string) =>
  '#' + [1, 3, 5].map((i) => {
    const paper = parseInt('#f6ead8'.slice(i, i + 2), 16)
    return Math.round(parseInt(color.slice(i, i + 2), 16) * 0.68 + paper * 0.32).toString(16).padStart(2, '0')
  }).join('')

/** một mảnh giấy đã vẽ: hình nền (có hoặc không viền) và các đốm màu cắt theo hình đó */
const PIECE = /<path d="([^"]*)" fill="(#[0-9a-fA-F]{6})"( stroke="[^"]*" stroke-width="3" stroke-linejoin="round")?\/><clipPath id="([^"]*)"><path d="[^"]*"\/><\/clipPath><g clip-path="url\(#[^)]*\)">(?:<ellipse [^>]*\/>)*<\/g>/g

/** mảnh quá nhỏ (cúc áo, hoa...) thì không làm phồng, kẻo tối đen */
function isSmall(d: string) {
  const n = d.match(/-?[\d.]+/g)!.map(Number)
  const side = (offset: number) => {
    const values = n.filter((_, i) => i % 2 === offset)
    return Math.max(...values) - Math.min(...values)
  }
  return Math.min(side(0), side(1)) < 26
}

/** Mép cắt gồ ghề thành đường bo tròn (cong qua trung điểm các cạnh), như mép nỉ nhồi bông. */
function rounded(d: string) {
  if (!/^M[\d.L -]+Z$/.test(d)) return d
  const raw = d.slice(1, -1).split('L').map((pair) => pair.trim().split(' ').map(Number))
  if (raw.length < 8) return d // ít đỉnh (tam giác, chữ nhật nhỏ): giữ góc
  // là mép: mỗi đỉnh kéo về giữa hai đỉnh kề, bớt lởm chởm
  const p = raw.map((q, i) => {
    const [a, b] = [raw[(i + raw.length - 1) % raw.length], raw[(i + 1) % raw.length]]
    return [0, 1].map((k) => +((a[k] + 2 * q[k] + b[k]) / 4).toFixed(1))
  })
  const mid = (i: number) => {
    const [a, b] = [p[i % p.length], p[(i + 1) % p.length]]
    return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  }
  return `M${mid(p.length - 1)}` + p.map(([x, y], i) => `Q${x} ${y} ${mid(i)}`).join('') + 'Z'
}

/**
 * Nỉ phồng: mỗi mảnh tối dần ở mép dưới, sáng ở mép trên như được nhồi bông, viền đen nét nhỏ,
 * cả hình phủ sợi nỉ. Chỉ là SVG, không cần vẽ lại.
 */
function puffy(svg: string, outline: string) {
  const [x, y, w, h] = /viewBox="([^"]*)"/.exec(svg)![1].split(' ').map(Number)
  const body = svg
    // bo tròn mọi đường cắt trước (hình, bóng, khung cắt dùng chung một đường)
    .replace(/ d="(M[^"]*Z)"/g, (_, d: string) => ` d="${rounded(d)}"`)
    .replace(PIECE, (_, d: string, fill: string, edge: string | undefined, id: string) => {
      const base = `<path d="${d}" fill="${fill}"/>`
      if (!edge) return base // mảng nền lớn: giữ phẳng
      const shade = isSmall(d)
        ? ''
        : `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})" fill="none">` +
          `<path d="${d}" stroke="#410" stroke-opacity=".4" stroke-width="15" filter="url(#soft)"/>` +
          `<path d="${d}" stroke="#fe9" stroke-opacity=".42" stroke-width="7" transform="translate(4 6)" filter="url(#soft)"/>` +
          `</g>`
      return `${base}${shade}<path d="${d}" fill="none" stroke="${outline}" stroke-width="1.8" stroke-linejoin="round"/>`
    })
  const area = `filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" color-interpolation-filters="sRGB"`
  const channels = ['R', 'G', 'B'].map((c) => `<feFunc${c} type="linear" slope="1.5" intercept="-0.25"/>`).join('')
  const defs =
    '<defs><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>' +
    // sợi mịn trộn với mảng loang to, rồi phủ lên màu; đậm màu thêm một chút
    `<filter id="felt" ${area}><feTurbulence type="fractalNoise" baseFrequency=".42" numOctaves="3" seed="7" result="fine"/>` +
    '<feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="11" result="patch"/>' +
    '<feComposite in="fine" in2="patch" operator="arithmetic" k2=".55" k3=".45"/>' +
    `<feColorMatrix type="saturate" values="0"/><feComponentTransfer>${channels}<feFuncA type="discrete" tableValues="1"/></feComponentTransfer>` +
    '<feBlend in2="SourceGraphic" mode="soft-light"/><feColorMatrix type="saturate" values="1.15"/>' +
    '<feComposite in2="SourceGraphic" operator="in"/></filter></defs>'
  return body.replace(/(<svg [^>]*>)([\s\S]*)<\/svg>/, (_, open: string, inner: string) => `${open}${defs}<g filter="url(#felt)">${inner}</g></svg>`)
}

export function restyle(svg: string, style: Style, colors: Record<string, string>): string {
  // đổi màu trước, theo màu gốc; rồi mới tới phong cách
  const edge = colors['#fbf1da'] ?? '#fbf1da'
  let out = svg.replace(/="(#[0-9a-fA-F]{6})"/g, (all, c: string) => {
    const to = colors[c.toLowerCase()]
    return to ? `="${to}"` : all
  })
  const edges = new RegExp(EDGE.source.replace('#fbf1da', edge), 'g')
  if (style === 'phang') out = out.replace(SHADOW, '').replace(BLOTS, '').replace(edges, '')
  if (style === 'muc') out = out.replace(SHADOW, '').replace(edges, ' stroke="#2f1d12" stroke-width="5" stroke-linejoin="round"')
  if (style === 'ni')
    out = out.replace(edges, ` stroke="${edge}" stroke-width="3.5" stroke-dasharray="11 9" stroke-linecap="round" stroke-linejoin="round"`)
  if (style === 'niphong') out = puffy(out, colors['#fbf1da'] ?? '#111')
  if (style === 'pastel') out = out.replace(/="(#[0-9a-fA-F]{6})"/g, (_, c: string) => `="${pastel(c)}"`)
  return out
}

/** Thư mục public dùng để render dự án; undefined = dùng public/ như thường. */
export function themedPublic(id: string, project: Project): string | undefined {
  const theme = loadTheme(id)
  if (!projectThemeKey(theme, project)) return undefined
  const dest = `out/theme/${id}/public`
  cpSync('public', dest, { recursive: true, force: true })
  for (const group of [...usedCharacters(project), SCENERY]) {
    if (!themeKey(theme, group)) continue
    const style = group === SCENERY ? theme.styles.scenery : theme.styles.characters
    for (const file of filesOf(group, project))
      writeFileSync(`${dest}/${file}`, restyle(readFileSync(`public/${file}`, 'utf8'), style, theme.colors[group] ?? {}))
  }
  return resolve(dest)
}
