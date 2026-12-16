/** Trạng thái một dự án (JSON), dùng cho trang Video. */
import { existsSync, statSync } from 'node:fs'
import { buildTimeline } from '../src/engine/timeline'
import { usedCharacters } from '../src/engine/validate'
import { review, videoHash } from './approval'
import { audioState } from './audio-state'
import { writtenState } from './board'
import { describe, lookOf, SECTION_KEYS, SECTIONS, withVariant } from './character-specs'
import { loadDesign } from './design-spec'
import { readableColors } from './color-info'
import { loadTheme, paletteOf, partColors, SCENERY } from './theme-lib'
import { flatten } from './scene-spec'
import { sceneHash, scenePreview } from './jobs'
import { findItem, nameOf, registry } from './library-lib'
import { loadManifest, loadProject, projectId, readJson, validate } from './lib'

const id = projectId()
const project = loadProject(id)
const errors = validate(id)
const audioReady = !errors.some((e) => e.includes('audio thiếu'))
const variants = existsSync('public/assets/variants.json')
  ? (readJson('public/assets/variants.json') as Record<string, number>)
  : {}

const assets = review(id, 'assets')
const theme = loadTheme(id)
/** mảnh hình của từng mục mô tả, để hiện ô màu */
const SECTION_FILES: Record<string, string[]> = {
  hat: ['hat'], face: ['head', 'brow'], beard: ['beard'], outfit: ['body', 'upper-arm', 'forearm', 'leg'],
  shape: [], accessory: ['hand-left', 'hand-right', 'glasses', 'back'],
}

/** "Áo", "Quần"... cho các màu chính của nhân vật. */
function rolesOf(character: string): Record<string, string> {
  const look = lookOf(character)
  if (!look) return {}
  const { robe, trim, pants, skin, hair, beard } = withVariant(look, variants[`character-${character}`] ?? 0)
  const roles: Record<string, string> = {}
  const add = (hex: string | undefined, name: string) => {
    if (!hex) return
    const key = hex.toLowerCase()
    roles[key] = roles[key] ? `${roles[key]}, ${name.toLowerCase()}` : name
  }
  add(robe, 'Áo')
  add(trim, 'Cổ, nẹp, đai, mũ')
  add(pants, 'Quần')
  add(skin, 'Da')
  add(hair, 'Tóc')
  add(beard, 'Râu')
  return roles
}
const stamp = `out/${id}.json`

/** Con vật, bối cảnh, đạo cụ do Claude tạo: sửa bằng một mô tả chung. */
function described(key: string) {
  const [, type, asset] = /^(character|environment|prop)-(.+)$/.exec(key)!
  const data = registry()
  const drawn = type === 'character' ? data.characters[asset]?.kind === 'creature' && data.characters[asset]
    : type === 'environment' ? data.environments[asset] : data.props[asset]
  if (!drawn) return {}
  const description = findItem(type as 'character' | 'environment' | 'prop', asset)!.description
  return { custom: true, sections: [{ key: 'shape', label: 'Mô tả', value: description, colors: [] }] }
}

/** Công cụ theo từng cảnh: bản xem thử và hoàn tác. `group` khớp nhóm ảnh ở bước dựng cảnh. */
const scenes = project.scenes.map((s, i) => {
  const file = scenePreview(id, s.id)
  const preview = existsSync(file) && existsSync(`${file}.json`)
    ? {
        version: Math.round(statSync(file).mtimeMs),
        outdated: errors.length > 0 || (readJson(`${file}.json`) as { hash?: string }).hash !== sceneHash(id, s.id),
      }
    : null
  const name = (key: string) => project.cast[key]?.name ?? key
  return {
    id: s.id,
    group: `Cảnh ${i + 1} · ${s.id}`,
    undo: existsSync(`projects/${id}/scene-backup/${s.id}.json`),
    preview,
    // dữ liệu để sửa góc máy bằng tay
    shots: flatten(s).shots,
    lines: s.lines.map((l) => ({ speaker: name(l.speaker), text: l.text })),
    targets: [
      ...s.characters.map((c) => ({ id: c.id, label: name(c.id) })),
      ...s.props.map((p) => ({ id: p.id, label: nameOf('prop', p.asset) })),
    ],
  }
})
console.log(
  JSON.stringify({
    title: project.project.title,
    seconds: errors.length ? null : buildTimeline(project, loadManifest(id)).frames / project.project.fps,
    audioReady,
    audio: audioState(id, project, loadManifest(id)),
    // lỗi audio đã thể hiện ở bước "Giọng đọc"
    errors: errors.filter((e) => !e.includes('audio thiếu')),
    assets: {
      ...assets,
      items: assets.items.map((i) => {
        const key = i.file.replace('.jpeg', '')
        const variant = variants[key] ?? 0
        const character = key.startsWith('character-') ? key.slice('character-'.length) : ''
        const look = character ? lookOf(character) : undefined
        if (!look) return { ...i, variant, ...described(key) }
        const design = loadDesign(character)
        const values = { ...describe(withVariant(look, variant)), ...design?.sections }
        return {
          ...i,
          variant,
          designed: !!design,
          custom: !!registry().characters[character],
          sections: SECTION_KEYS.map((k) => ({
            key: k,
            label: SECTIONS[k].label,
            value: readableColors(values[k], theme.colors[character]),
            // hình gốc không có phụ kiện (kính của người mù thuộc khuôn mặt)
            colors: k === 'accessory' && !design?.sections.accessory ? [] : partColors(character, SECTION_FILES[k], theme),
          })),
        }
      }),
    },
    storyboard: review(id, 'storyboard'),
    scenes,
    theme: {
      current: theme,
      groups: [...usedCharacters(project), SCENERY].map((key) => ({
        key,
        label: key === SCENERY ? 'Bối cảnh và đạo cụ' : (Object.values(project.cast).find((c) => c.character === key)?.name ?? key),
        colors: paletteOf(key, project, key === SCENERY ? {} : rolesOf(key)),
      })),
    },
    written: writtenState(id, project),
    video: existsSync(`out/${id}.mp4`)
      ? { outdated: errors.length > 0 || !existsSync(stamp) || (readJson(stamp) as { hash: string }).hash !== videoHash(id) }
      : null,
  }),
)
