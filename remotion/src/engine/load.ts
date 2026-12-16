/** calculateMetadata: xác thực JSON, nạp rig, kiểm tra asset, lập timeline. */
import { type CalculateMetadataFunction, staticFile } from 'remotion'
import { manifestSchema, projectSchema, rigSchema, type Manifest, type Project, type Rig } from '../schema'
import { buildTimeline, type Timeline } from './timeline'
import { checkReferences, requiredAssets, usedCharacters } from './validate'

export type Resolved = { project: Project; manifest: Manifest; rigs: Record<string, Rig>; timeline: Timeline }
export type MovieProps = { project: unknown; manifest: unknown; resolved?: Resolved }

const fail = (errors: string[]) => {
  if (errors.length) throw new Error(`Dự án không hợp lệ:\n- ${errors.join('\n- ')}`)
}

export const loadMovie: CalculateMetadataFunction<MovieProps> = async ({ props }) => {
  const project = projectSchema.parse(props.project)
  const manifest = manifestSchema.parse(props.manifest)
  fail(checkReferences(project, manifest))

  const rigs: Record<string, Rig> = {}
  for (const id of usedCharacters(project)) {
    const res = await fetch(staticFile(`assets/characters/${id}/rig.json`))
    if (!res.ok) fail([`thiếu rig của nhân vật "${id}"`])
    rigs[id] = rigSchema.parse(await res.json())
  }
  // báo thiếu asset thay vì render hình trống
  const missing: string[] = []
  await Promise.all(
    requiredAssets(project, manifest, rigs).map(async (file) => {
      const res = await fetch(staticFile(file), { method: 'HEAD' })
      if (!res.ok) missing.push(`thiếu file public/${file}`)
    }),
  )
  fail(missing)

  const timeline = buildTimeline(project, manifest)
  return {
    durationInFrames: timeline.frames,
    fps: project.project.fps,
    width: project.project.width,
    height: project.project.height,
    props: { ...props, resolved: { project, manifest, rigs, timeline } },
  }
}
