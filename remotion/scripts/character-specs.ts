/** Thông số hình gốc của các nhân vật, mô tả bằng chữ (prompt gốc) và các mục được phép sửa. */

import { existsSync, readdirSync, readFileSync } from 'node:fs'

export type Look = {
  robe: string
  trim: string
  pants: string
  skin: string
  hair: string
  hat: 'khan' | 'non' | 'tuft'
  beard?: string
  blind?: boolean
  height?: number // tỉ lệ chân
}

export const LOOKS: Record<string, Look> = {
  'thay-mot': { robe: '#7c4a2d', trim: '#c9932b', pants: '#3f342c', skin: '#e9b98a', hair: '#cfc6b8', hat: 'khan', beard: '#efe8da', blind: true },
  'thay-hai': { robe: '#55693f', trim: '#a8452f', pants: '#4a3b30', skin: '#dca678', hair: '#2e2119', hat: 'non', beard: '#3a2a20', blind: true, height: 0.92 },
  'thay-ba': { robe: '#a8452f', trim: '#4f6138', pants: '#3b2f45', skin: '#e3ae7e', hair: '#2e2119', hat: 'khan', blind: true, height: 1.06 },
  'be-ti': { robe: '#d99a26', trim: '#4f6138', pants: '#6b4a32', skin: '#f0c497', hair: '#2e2119', hat: 'tuft', height: 0.55 },
}

const CHARACTERS = 'public/assets/characters'
const lookFile = (id: string) => `${CHARACTERS}/${id}/look.json`

/** Hình gốc của nhân vật: có sẵn trong LOOKS, hoặc tạo theo truyện. */
export const lookOf = (id: string): Look | undefined =>
  LOOKS[id] ?? (existsSync(lookFile(id)) ? (JSON.parse(readFileSync(lookFile(id), 'utf8')) as Look) : undefined)

export const storyCharacters = () =>
  readdirSync(CHARACTERS).filter((id) => !LOOKS[id] && existsSync(lookFile(id)))

export const ROBES = ['#3f5a73', '#6b3d5a', '#2f6b63', '#8a6a2f', '#4b5a2e']

/** Áp mẫu màu (public/assets/variants.json) lên hình gốc. */
export const withVariant = (look: Look, variant: number): Look =>
  variant ? { ...look, robe: ROBES[(variant - 1) % ROBES.length] } : look

export const PARTS = ['body', 'leg', 'upperArm', 'forearm', 'head', 'hat', 'beard', 'handL', 'handR', 'glasses', 'back'] as const
export type Part = (typeof PARTS)[number]
export type Field = 'blind' | 'browColor' | 'legScale'

/** Mỗi mục mô tả chỉ được vẽ lại đúng những mảnh này. */
export const SECTIONS = {
  hat: { label: 'Mũ / tóc', parts: ['hat'], fields: [] },
  face: { label: 'Khuôn mặt', parts: ['head'], fields: ['blind', 'browColor'] },
  beard: { label: 'Râu', parts: ['beard'], fields: [] },
  outfit: { label: 'Trang phục', parts: ['body', 'upperArm', 'forearm', 'leg'], fields: [] },
  shape: { label: 'Dáng người', parts: ['body', 'upperArm', 'forearm', 'leg'], fields: ['legScale'] },
  accessory: { label: 'Phụ kiện', parts: ['handL', 'handR', 'glasses', 'back'], fields: [] },
} as const satisfies Record<string, { label: string; parts: readonly Part[]; fields: readonly Field[] }>

export type SectionKey = keyof typeof SECTIONS
export type Sections = Record<SectionKey, string>
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[]

const COLORS: Record<string, string> = {
  '#7c4a2d': 'nâu', '#55693f': 'xanh rêu', '#a8452f': 'đỏ gạch', '#d99a26': 'vàng nghệ', '#3f5a73': 'xanh lam',
  '#6b3d5a': 'tím mận', '#2f6b63': 'xanh ngọc sẫm', '#8a6a2f': 'vàng nâu', '#4b5a2e': 'xanh rêu sẫm',
  '#c9932b': 'vàng đất', '#4f6138': 'xanh rêu', '#3f342c': 'nâu sẫm', '#4a3b30': 'nâu sẫm', '#3b2f45': 'tím than',
  '#6b4a32': 'nâu', '#efe8da': 'bạc trắng', '#3a2a20': 'đen nâu', '#cfc6b8': 'bạc', '#2e2119': 'đen',
}
const color = (hex: string) => `${COLORS[hex] ?? 'màu'} (${hex})`

export function describe(look: Look): Sections {
  const height = look.height ?? 1
  return {
    hat: look.hat === 'khan'
      ? `Khăn xếp ${color(look.trim)}, có một đường viền sáng.`
      : look.hat === 'non'
        ? 'Nón lá màu rơm (#d9b36c), có hai đường đan.'
        : `Tóc ${color(look.hair)} để chỏm trên đỉnh đầu, buộc dây đỏ.`,
    face: `${height < 0.7 ? 'Trẻ con' : 'Người lớn'}, ${look.blind ? 'mù (mắt nhắm)' : 'mắt sáng'}, da ${look.skin}, mặt tròn, má hồng, lông mày ${color(look.beard ?? look.hair)}.`,
    beard: look.beard ? `Râu ${color(look.beard)}, dáng nhọn, dài vừa.` : 'Không có râu.',
    outfit: `Áo dài ${color(look.robe)}, cổ, nẹp và đai ${color(look.trim)}; quần ${color(look.pants)}, giày nâu.`,
    shape: height < 0.7 ? 'Trẻ con, thấp, chân ngắn.' : height < 1 ? 'Người hơi thấp, thân trung bình.'
      : height > 1 ? 'Người hơi cao, thân trung bình.' : 'Dáng người trung bình, chân dài vừa.',
    accessory: 'Không có phụ kiện.',
  }
}
