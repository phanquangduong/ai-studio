/** Danh mục kho chung: hình có sẵn từ đầu và hình tạo thêm (public/assets/library.json). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { CharacterEntry, EnvironmentEntry, PropEntry } from '../src/engine/library'
import { describe, LOOKS, lookOf, storyCharacters } from './character-specs'

export type AssetType = 'character' | 'environment' | 'prop'
export type LibraryItem = { type: AssetType; id: string; name: string; description: string; kind?: 'human' | 'creature' }

const FILE = 'public/assets/library.json'
type Registry = {
  characters: Record<string, CharacterEntry>
  environments: Record<string, EnvironmentEntry>
  props: Record<string, PropEntry>
}
const GROUP = { character: 'characters', environment: 'environments', prop: 'props' } as const

/** Đọc lại từ đĩa mỗi lần: trong một lần chạy có thể vừa ghi thêm. */
export const registry = (): Registry =>
  existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Registry) : { characters: {}, environments: {}, props: {} }

export function register<T extends AssetType>(type: T, id: string, entry: Registry[(typeof GROUP)[T]][string]) {
  const data = registry()
  data[GROUP[type]][id] = entry as never
  writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n')
}

const person = (id: string, name: string, description: string): LibraryItem =>
  ({ type: 'character', kind: 'human', id, name, description })

const BUILTIN: LibraryItem[] = [
  person('thay-mot', 'Thầy bói râu bạc', 'Ông thầy bói già, mù, râu bạc, khăn xếp, áo dài nâu'),
  person('thay-hai', 'Thầy bói đội nón', 'Ông thầy bói mù, râu đen, nón lá, áo dài xanh rêu'),
  person('thay-ba', 'Thầy bói áo đỏ', 'Ông thầy bói mù, cao, không râu, khăn xếp, áo dài đỏ gạch'),
  person('be-ti', 'Bé Tí', 'Bé trai, tóc để chỏm buộc dây đỏ, áo vàng nghệ'),
  { type: 'environment', id: 'village', name: 'Sân làng quê', description: 'Sân đất làng quê Việt Nam: nhà mái ngói, luỹ tre, núi xa, trời nắng' },
  { type: 'environment', id: 'paper', name: 'Phông giấy', description: 'Phông giấy trơn cho mở đầu / kết' },
  { type: 'prop', id: 'elephant', name: 'Voi', description: 'Con voi to đứng yên, vòi và tai cử động' },
  { type: 'prop', id: 'tree', name: 'Cây', description: 'Cây to tán tròn' },
  { type: 'prop', id: 'basket', name: 'Rổ', description: 'Cái rổ tre nhỏ' },
]

export function listLibrary(): LibraryItem[] {
  const data = registry()
  const items: LibraryItem[] = [...BUILTIN]
  const known = new Set(items.map((i) => i.id))
  for (const [type, group] of Object.entries(GROUP) as [AssetType, keyof Registry][])
    for (const [id, e] of Object.entries(data[group]))
      items.push({ type, id, name: e.name, description: e.description, ...('kind' in e && { kind: e.kind }) })
  for (const id of items.map((i) => i.id)) known.add(id)
  // nhân vật theo truyện tạo từ trước khi có kho chung
  for (const id of storyCharacters()) {
    if (known.has(id) || LOOKS[id]) continue
    const d = describe(lookOf(id)!)
    items.push(person(id, id, `${d.face} ${d.outfit}`))
  }
  return items
}

export const findItem = (type: AssetType, id: string) => listLibrary().find((i) => i.type === type && i.id === id)
export const nameOf = (type: AssetType, id: string) => findItem(type, id)?.name ?? id

export const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Mã mới, không trùng hình nào trong kho. */
export function newId(name: string) {
  const taken = new Set(listLibrary().map((i) => i.id))
  const base = slug(name).slice(0, 32) || 'hinh'
  let id = base
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
  return id
}
