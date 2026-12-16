import { existsSync, readFileSync } from 'node:fs'
import { manifestSchema, projectSchema, rigSchema, type Manifest, type Rig } from '../src/schema'
import { checkReferences, requiredAssets, usedCharacters } from '../src/engine/validate'

export const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'))

export function projectId() {
  const id = process.argv.slice(2).find((a) => !a.startsWith('--'))
  if (!id || !existsSync(`projects/${id}/project.json`)) {
    console.error('Cách dùng: <script> <tên thư mục trong projects/>')
    process.exit(1)
  }
  return id
}

export const loadProject = (id: string) => projectSchema.parse(readJson(`projects/${id}/project.json`))

export const manifestPath = (id: string) => `projects/${id}/audio-manifest.json`
export const loadManifest = (id: string): Manifest =>
  existsSync(manifestPath(id)) ? manifestSchema.parse(readJson(manifestPath(id))) : { lines: {} }

/** Kiểm tra đầy đủ: schema, tham chiếu, audio và file asset. */
export function validate(id: string): string[] {
  const project = loadProject(id)
  const manifest = loadManifest(id)
  const errors = checkReferences(project, manifest)
  if (errors.length) return errors

  const rigs: Record<string, Rig> = {}
  for (const c of usedCharacters(project)) {
    const file = `public/assets/characters/${c}/rig.json`
    if (!existsSync(file)) errors.push(`thiếu ${file}`)
    else rigs[c] = rigSchema.parse(readJson(file))
  }
  for (const file of requiredAssets(project, manifest, rigs))
    if (!existsSync(`public/${file}`)) errors.push(`thiếu file public/${file}`)
  return errors
}

/** --json: in mỗi dòng một JSON để server đọc tiến độ. */
export const jsonMode = process.argv.includes('--json')
export const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]

export function progress(value: number, message: string) {
  console.log(jsonMode ? JSON.stringify({ progress: value, message }) : message)
}

export function die(message: string): never {
  if (jsonMode) console.log(JSON.stringify({ error: message }))
  else console.error(message)
  process.exit(1)
}

process.on('uncaughtException', (e) => die(e.message))
