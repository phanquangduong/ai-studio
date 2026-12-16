/** Danh sách ảnh cần duyệt. Mỗi ảnh có "vân tay" riêng tính từ đúng những gì nó phụ thuộc. */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { ENVIRONMENTS } from '../src/environments/library'
import { PROP_FILES } from '../src/engine/propFiles'
import { buildTimeline, lineKey, resolveTime } from '../src/engine/timeline'
import { usedCharacters } from '../src/engine/validate'
import { rigSchema, type Project, type Rig, type Scene } from '../src/schema'
import { loadManifest, loadProject, readJson } from './lib'
import { nameOf } from './library-lib'
import { loadTheme, projectThemeKey, SCENERY, themeKey, type Theme } from './theme-lib'

export const STAGES = ['assets', 'storyboard'] as const
export type Stage = (typeof STAGES)[number]
export type Job = {
  group: string
  label: string
  file: string
  text?: string
  hash: string
  composition: 'Movie' | 'Sheet'
  inputProps: Record<string, unknown>
  frame: number
}

const filesIn = (path: string): string[] => {
  if (!existsSync(path)) return [path]
  if (/\.\w+$/.test(path)) return [path]
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `${e.parentPath}/${e.name}`.replaceAll('\\', '/'))
}

const digest = (files: string[], extra = '') => {
  const hash = createHash('sha1').update(extra)
  for (const file of [...new Set(files.flatMap(filesIn))].sort())
    hash.update(file).update(existsSync(file) ? readFileSync(file) : 'missing')
  return hash.digest('hex').slice(0, 16)
}

export const loadRigs = (project: Project): Record<string, Rig> =>
  Object.fromEntries(
    usedCharacters(project).map((c) => [c, rigSchema.parse(readJson(`public/assets/characters/${c}/rig.json`))]),
  )

/** Các file quyết định hình của một nhân vật / background / đạo cụ. */
const assetFiles = {
  character: (id: string) => [`public/assets/characters/${id}`, 'src/characters'],
  environment: (id: string) => [
    ...(ENVIRONMENTS[id]?.layers.map((l) => `public/${l.asset}`) ?? []),
    'public/assets/env/leaf.svg',
    'src/environments',
  ],
  prop: (id: string) => [...(PROP_FILES[id]?.map((f) => `public/${f}`) ?? []), 'src/engine/props.tsx'],
}
type Kind = keyof typeof assetFiles

function assetJobs(project: Project, theme: Theme): Job[] {
  const rigs = loadRigs(project)
  const unique = (list: string[]) => [...new Set(list)]
  const characterName = (c: string) => Object.values(project.cast).find((m) => m.character === c)?.name ?? c
  const envNames: Record<string, string> = { village: 'Làng quê', paper: 'Phông tiêu đề / kết' }
  const job = (group: string, label: string, kind: Kind, id: string): Job => ({
    group,
    label,
    file: `${kind}-${id}.jpeg`,
    hash: digest(
      [...assetFiles[kind](id), 'src/review', 'public/assets/textures/paper.png'],
      themeKey(theme, kind === 'character' ? id : SCENERY),
    ),
    composition: 'Sheet',
    frame: 0,
    inputProps: { kind, id, rig: rigs[id] },
  })
  return [
    ...Object.keys(rigs).map((c) => job('Nhân vật', characterName(c), 'character', c)),
    ...unique(project.scenes.map((s) => s.environment))
      .filter((e) => ENVIRONMENTS[e])
      .map((e) => job('Background', envNames[e] ?? nameOf('environment', e), 'environment', e)),
    ...unique(project.scenes.flatMap((s) => s.props.map((p) => p.asset))).map((p) => job('Đạo cụ', nameOf('prop', p), 'prop', p)),
  ]
}

function sceneFiles(project: Project, scene: Scene) {
  return [
    ...scene.characters.flatMap((c) => assetFiles.character(project.cast[c.id].character!)),
    ...assetFiles.environment(scene.environment),
    ...scene.props.flatMap((p) => assetFiles.prop(p.asset)),
    ...scene.titles.flatMap((t) => t.items?.flatMap((i) => (i.image ? [`public/${i.image}`] : [])) ?? []),
    'public/assets/textures/paper.png',
    // code dựng hình dùng chung
    ...['animation', 'camera', 'engine', 'motion', 'transitions', 'schema'].map((d) => `src/${d}`),
  ]
}

/** Mỗi góc máy của mỗi cảnh một khung hình. */
function storyboardJobs(id: string, project: Project): Job[] {
  const manifest = loadManifest(id)
  const themed = projectThemeKey(loadTheme(id), project)
  const { fps } = project.project
  const timeline = buildTimeline(project, manifest)
  return project.scenes.flatMap((scene, s) => {
    const time = timeline.scenes[s]
    const nextOverlap = (timeline.scenes[s + 1]?.transitionFrames ?? 0) / fps
    const starts = scene.shots.map((shot) => resolveTime(shot.at, time))
    // chỉ cảnh này: sửa cảnh khác không làm mất duyệt của cảnh này
    const hash = digest(
      sceneFiles(project, scene),
      JSON.stringify([
        scene,
        project.cast,
        project.project,
        scene.lines.map((_, i) => manifest.lines[lineKey(scene.id, i)]),
        time.frames,
        time.transitionFrames,
        nextOverlap,
      ]) + themed,
    )
    return scene.shots.map((shot, i): Job => {
      const from = starts[i]
      const to = starts[i + 1] ?? time.seconds
      // tránh chụp đúng lúc đang chuyển cảnh
      const latest = Math.min(to - 0.05, time.seconds - nextOverlap - 0.05)
      const t = Math.max(time.transitionFrames / fps, Math.min(from + (to - from) * 0.6, latest))
      const text = time.lines
        .filter((l) => l.start < to && l.end > from)
        .map((l) => `${project.cast[l.speaker].name}: ${scene.lines[l.index].text}`)
        .join('\n')
      return {
        group: `Cảnh ${s + 1} · ${scene.id}`,
        label: `Góc ${i + 1} · ${shot.preset}`,
        text: text || undefined,
        file: `${scene.id.replace(/[^A-Za-z0-9_-]/g, '_')}-${i + 1}.jpeg`,
        hash,
        composition: 'Movie',
        inputProps: { project, manifest },
        frame: Math.min(timeline.frames - 1, time.from + Math.round(t * fps)),
      }
    })
  })
}

export const scenePreview = (id: string, scene: string) => `out/scenes/${id}/${scene}.mp4`

/** Vân tay của một cảnh, giống vân tay ảnh storyboard của cảnh đó. */
export const sceneHash = (id: string, scene: string) =>
  storyboardJobs(id, loadProject(id)).find((j) => j.group.endsWith(` · ${scene}`))?.hash

export function buildJobs(id: string, stage: Stage): Job[] {
  const project = loadProject(id)
  return stage === 'assets' ? assetJobs(project, loadTheme(id)) : storyboardJobs(id, project)
}
