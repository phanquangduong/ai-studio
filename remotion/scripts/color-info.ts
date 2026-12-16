/** Tên màu tiếng Việt và tên bộ phận, để hiển thị cho người dùng thay vì mã màu. */
import { basename } from 'node:path'

export function colorName(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)
  if (l < 0.13) return 'đen'
  if (l > 0.84 && h >= 25 && h < 65) return 'kem'
  if (s < 0.12) return l > 0.85 ? 'trắng' : l > 0.6 ? 'xám nhạt' : l < 0.3 ? 'xám sẫm' : 'xám'
  const hue =
    h < 14 || h >= 345 ? 'đỏ'
    : h < 45 ? (l < 0.45 ? 'nâu' : s < 0.55 ? 'nâu vàng' : 'cam')
    : h < 65 ? 'vàng'
    : h < 160 ? 'xanh lá'
    : h < 195 ? 'xanh ngọc'
    : h < 250 ? 'xanh lam'
    : h < 290 ? 'tím'
    : 'hồng'
  return l < 0.28 ? `${hue} sẫm` : l > 0.72 ? `${hue} nhạt` : hue
}

/** Thay mã màu trong một câu mô tả bằng tên màu. `colors` là màu đã đổi của dự án. */
export function readableColors(text: string, colors: Record<string, string> = {}): string {
  return (
    text
      // "nâu (#7c4a2d)" → "nâu"; màu đã đổi thì lấy tên của màu mới
      .replace(/([\p{L} ]+?)\s*\((#[0-9a-fA-F]{6})\)/gu, (_, words: string, hex: string) => {
        const to = colors[hex.toLowerCase()]
        const noun = /^(.*?)\s*màu$/.exec(words)
        if (noun) return `${noun[1]} màu ${colorName(to ?? hex)}`.trim()
        if (!to) return words
        const lead = words.split(' ').slice(0, words.startsWith(' ') ? 2 : 1).join(' ')
        return `${lead} ${colorName(to)}`
      })
      // mã đứng một mình: "da #e9b98a"
      .replace(/#[0-9a-fA-F]{6}/g, (hex) => colorName(colors[hex.toLowerCase()] ?? hex))
  )
}

const PARTS: Record<string, string> = {
  body: 'Thân áo', 'upper-arm': 'Tay áo', forearm: 'Cẳng tay, bàn tay', leg: 'Chân', head: 'Đầu, mặt', hat: 'Mũ / tóc', beard: 'Râu',
  brow: 'Lông mày', glasses: 'Kính', back: 'Đồ đeo lưng', 'hand-left': 'Đồ cầm tay trái', 'hand-right': 'Đồ cầm tay phải',
  eyes: 'Mắt', mouth: 'Miệng',
  sky: 'Bầu trời', sun: 'Mặt trời', cloud: 'Mây', mountains: 'Núi xa', hills: 'Đồi', village: 'Nhà và tre', ground: 'Mặt đất',
  'foreground-left': 'Cỏ phía trước', 'foreground-right': 'Cỏ phía trước', leaf: 'Lá rơi', backdrop: 'Phông mở đầu / kết',
  elephant: 'Voi', tree: 'Cây', basket: 'Rổ',
  armL: 'Chân trước / cánh', armR: 'Chân trước / cánh', foreL: 'Chân trước', foreR: 'Chân trước', legL: 'Chân sau', legR: 'Chân sau',
  tail: 'Đuôi', far: 'Cảnh xa', near: 'Cảnh giữa', front: 'Tiền cảnh', prop: 'Đạo cụ',
}
/** Tên bộ phận của một file hình, ví dụ assets/characters/x/eyes/open.svg → "Mắt". */
export function partName(file: string): string {
  const folder = basename(file.slice(0, file.lastIndexOf('/')))
  return (folder === 'eyes' || folder === 'mouth' || folder === 'elephant' ? PARTS[folder] : PARTS[basename(file, '.svg')]) ?? 'Khác'
}
