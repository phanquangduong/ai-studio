/** Kiểm tra chéo sau Zod và liệt kê asset cần có. Dùng chung cho Node và trình duyệt. */
import { ENVIRONMENTS } from '../environments/library'
import type { Manifest, Project, Rig } from '../schema'
import { PROP_FILES } from './propFiles'
import { lineKey } from './timeline'

export function checkReferences(project: Project, manifest?: Manifest): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const scene of project.scenes) {
    const where = `cảnh "${scene.id}"`
    if (ids.has(scene.id)) errors.push(`${where}: trùng id`)
    ids.add(scene.id)
    if (!ENVIRONMENTS[scene.environment]) errors.push(`${where}: không có môi trường "${scene.environment}"`)
    for (const actor of scene.characters)
      if (!project.cast[actor.id]?.character) errors.push(`${where}: "${actor.id}" không có nhân vật trong cast`)
    for (const prop of scene.props)
      if (!PROP_FILES[prop.asset]) errors.push(`${where}: không có đạo cụ "${prop.asset}"`)
    for (const shot of scene.shots) {
      const t = shot.target
      if (typeof t === 'string' && ![...scene.characters, ...scene.props].some((x) => x.id === t))
        errors.push(`${where}: camera target "${t}" không tồn tại`)
    }
    const refs = [
      ...scene.shots.map((s) => s.at),
      ...scene.sfx.map((s) => s.at),
      ...scene.titles.map((s) => s.at),
      ...scene.characters.flatMap((c) => [c.moveAt, ...c.actions.map((a) => a.at)]),
    ]
    for (const r of refs)
      if (typeof r !== 'number' && r.line >= scene.lines.length) errors.push(`${where}: neo vào câu ${r.line} không tồn tại`)
    scene.lines.forEach((line, i) => {
      const cast = project.cast[line.speaker]
      if (!cast) return void errors.push(`${where}: người nói "${line.speaker}" không có trong cast`)
      if (!manifest) return
      const audio = manifest.lines[lineKey(scene.id, i)]
      if (!audio || audio.text !== line.text || audio.voice !== cast.voice)
        errors.push(`${where}, câu ${i}: audio thiếu hoặc cũ. Chạy: npm run audio -- ${project.project.id}`)
    })
  }
  return errors
}

export const usedCharacters = (project: Project) => [
  ...new Set(project.scenes.flatMap((s) => s.characters.map((c) => project.cast[c.id].character!))),
]

/** Mọi file (đường dẫn trong public/) mà dự án cần. */
export function requiredAssets(project: Project, manifest: Manifest, rigs: Record<string, Rig>): string[] {
  const files = new Set<string>(['assets/textures/paper.png', 'assets/audio/whoosh.wav'])
  if (project.music) files.add(project.music.file)
  for (const scene of project.scenes) {
    ENVIRONMENTS[scene.environment].layers.forEach((l) => files.add(l.asset))
    if (ENVIRONMENTS[scene.environment].leaves) files.add('assets/env/leaf.svg')
    scene.props.forEach((p) => PROP_FILES[p.asset].forEach((f) => files.add(f)))
    scene.sfx.forEach((s) => files.add(s.file))
    scene.titles.forEach((t) => t.items?.forEach((i) => i.image && files.add(i.image)))
    scene.lines.forEach((_, i) => {
      const audio = manifest.lines[lineKey(scene.id, i)]
      if (audio) files.add(audio.file)
    })
  }
  for (const [id, rig] of Object.entries(rigs))
    for (const part of rig.parts)
      for (const file of [part.file, ...Object.values(part.variants ?? {})])
        if (file) files.add(`assets/characters/${id}/${file}`)
  return [...files]
}
