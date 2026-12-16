/**
 * Kho chung: nhân vật, bối cảnh, đạo cụ tạo thêm theo truyện, dùng lại được giữa các dự án.
 * Dữ liệu ở public/assets/library.json (scripts ghi, engine và trang duyệt đọc).
 */
import data from '../../public/assets/library.json'
import type { EnvLayer } from '../schema'

export type CharacterEntry = { name: string; kind: 'human' | 'creature'; description: string }
export type EnvironmentEntry = { name: string; description: string; layers: EnvLayer[] }
/** (x, y, width, height): khung ảnh so với điểm giữa dưới chân đạo cụ */
export type PropEntry = { name: string; description: string; file: string; x: number; y: number; width: number; height: number; sway: boolean }

export const LIBRARY = data as unknown as {
  characters: Record<string, CharacterEntry>
  environments: Record<string, EnvironmentEntry>
  props: Record<string, PropEntry>
}
