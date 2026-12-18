/** In danh sách asset hiện có (kho chung + hình có sẵn) để AI agent chọn đúng mã. */
import { listLibrary } from './library-lib'

const TITLES = { character: 'Nhân vật', environment: 'Môi trường', prop: 'Đạo cụ' } as const
for (const [type, title] of Object.entries(TITLES)) {
  console.log(`${title}:`)
  for (const i of listLibrary().filter((x) => x.type === type)) console.log(`  ${i.id}: ${i.name} (${i.description})`)
}
