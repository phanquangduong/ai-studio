/** Một cảnh: môi trường + đạo cụ + nhân vật theo camera, lớp chữ và âm thanh. */
import { Audio } from '@remotion/media'
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { cameraAt, layerStyle, W, type Camera } from '../camera/camera'
import { actorPosition, characterPose } from '../characters/animator'
import { Character } from '../characters/Character'
import { EnvironmentLayers, Leaves, PaperGrain } from '../environments/Environment'
import { ENVIRONMENTS } from '../environments/library'
import { Subtitle } from '../motion/Subtitles'
import { Title } from '../motion/Titles'
import type { Scene } from '../schema'
import { PROPS } from './props'
import { lineKey, resolveTime, type SceneTime } from './timeline'
import type { Resolved } from './load'

function Props({ scene, order, cam, t, time }: { scene: Scene; order: 'behind' | 'front'; cam: Camera; t: number; time: SceneTime }) {
  return (
    <>
      {scene.props
        .filter((p) => p.order === order)
        .map((p) => {
          const Prop = PROPS[p.asset]
          return (
            <div key={p.id} style={layerStyle(cam, p.depth)}>
              <div style={{ position: 'absolute', left: p.position.x, top: p.position.y, transform: `scale(${p.scale})`, transformOrigin: '0 0' }}>
                <Prop t={t} time={time} />
              </div>
            </div>
          )
        })}
    </>
  )
}

export function SceneView({ scene, time, data }: { scene: Scene; time: SceneTime; data: Resolved }) {
  const frame = useCurrentFrame()
  const { fps, width } = useVideoConfig()
  const t = frame / fps
  const { project, manifest, rigs } = data
  const env = ENVIRONMENTS[scene.environment]
  const heights = Object.fromEntries(
    scene.characters.flatMap((c) => {
      const bounds = rigs[project.cast[c.id].character!].bounds
      return bounds ? [[c.id, -bounds.y]] : []
    }),
  )
  const cam = cameraAt(scene, time, t, heights)
  const speaking = time.lines.find((l) => t >= l.start && t < l.end)

  const actors = scene.characters
    .map((actor) => ({ actor, pos: actorPosition(actor, time, t) }))
    .sort((a, b) => a.pos.y - b.pos.y)

  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#f1dfb8' }}>
      {/* khung thiết kế 1920x1080 co giãn theo độ phân giải đầu ra */}
      <div style={{ position: 'absolute', width: W, height: 1080, transformOrigin: '0 0', transform: `scale(${width / W})` }}>
        <EnvironmentLayers env={env} cam={cam} t={t} side="back" />
        <Props scene={scene} order="behind" cam={cam} t={t} time={time} />
        <div style={layerStyle(cam, 1)}>
          {actors.map(({ actor, pos }) => {
            const id = project.cast[actor.id].character!
            return (
              <Character key={actor.id} id={id} rig={rigs[id]} pose={characterPose(actor, time, manifest, t)} x={pos.x} y={pos.y} scale={actor.scale} flip={actor.facing === 'left'} />
            )
          })}
        </div>
        <Props scene={scene} order="front" cam={cam} t={t} time={time} />
        <EnvironmentLayers env={env} cam={cam} t={t} side="front" />
        {env.leaves ? <Leaves count={env.leaves} t={t} /> : null}
        {scene.tint && <AbsoluteFill style={{ background: scene.tint, mixBlendMode: 'multiply' }} />}
        <PaperGrain />

        {scene.titles.map((spec, i) => (
          <Sequence key={i} from={Math.round(resolveTime(spec.at, time) * fps)} durationInFrames={Math.round(spec.duration * fps)}>
            <Title spec={spec} />
          </Sequence>
        ))}
        {project.project.subtitles && speaking && (
          <Subtitle
            text={scene.lines[speaking.index].text}
            emphasis={scene.lines[speaking.index].emphasis}
            speaker={project.cast[speaking.speaker].name}
            color={project.cast[speaking.speaker].color}
            progress={(t - speaking.start) / (speaking.end - speaking.start)}
          />
        )}
      </div>

      {time.lines.map((l) => (
        <Sequence key={l.index} from={Math.round(l.start * fps)} layout="none">
          <Audio src={staticFile(manifest.lines[lineKey(scene.id, l.index)].file)} />
        </Sequence>
      ))}
      {scene.sfx.map((s, i) => (
        <Sequence key={i} from={Math.round(resolveTime(s.at, time) * fps)} layout="none">
          <Audio src={staticFile(s.file)} volume={s.volume} />
        </Sequence>
      ))}
      {time.transitionFrames > 0 && <Audio src={staticFile('assets/audio/whoosh.wav')} volume={0.45} />}
    </AbsoluteFill>
  )
}
