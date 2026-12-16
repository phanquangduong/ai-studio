/** Composition gốc: xếp cảnh, chuyển cảnh, nhạc nền (tự hạ khi có thoại). */
import { Audio } from '@remotion/media'
import { linearTiming, TransitionSeries } from '@remotion/transitions'
import { Fragment } from 'react'
import { AbsoluteFill, Easing, interpolate, staticFile, useVideoConfig } from 'remotion'
import { useFonts } from '../motion/fonts'
import { presentation } from '../transitions/presentations'
import type { MovieProps, Resolved } from './load'
import { SceneView } from './SceneView'


function Music({ data }: { data: Resolved }) {
  const { fps, durationInFrames } = useVideoConfig()
  const { project, timeline } = data
  if (!project.music) return null
  const speech = timeline.scenes.flatMap((s) => s.lines.map((l) => [s.from + l.start * fps, s.from + l.end * fps]))
  const base = project.music.volume
  const ramp = fps * 0.35
  const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

  const volume = (f: number) => {
    // khoảng cách (frame) tới đoạn thoại gần nhất: 0 = đang nói
    const gap = Math.min(ramp, ...speech.map(([a, b]) => Math.max(0, a - f, f - b)))
    const duck = interpolate(gap, [0, ramp], [0.3, 1], clamp)
    const fade = interpolate(f, [0, fps, durationInFrames - fps * 2, durationInFrames], [0, 1, 1, 0], clamp)
    return base * duck * fade
  }
  return <Audio src={staticFile(project.music.file)} loop volume={volume} />
}

export function Movie({ resolved }: MovieProps) {
  useFonts()
  if (!resolved) return null
  const { project, timeline } = resolved
  return (
    <AbsoluteFill>
      <TransitionSeries>
        {project.scenes.map((scene, i) => {
          const time = timeline.scenes[i]
          const type = scene.transition.type
          return (
            <Fragment key={scene.id}>
              {time.transitionFrames > 0 && type !== 'none' && (
                <TransitionSeries.Transition
                  presentation={presentation(type)}
                  timing={linearTiming({ durationInFrames: time.transitionFrames, easing: Easing.inOut(Easing.cubic) })}
                />
              )}
              <TransitionSeries.Sequence durationInFrames={time.frames}>
                <SceneView scene={scene} time={time} data={resolved} />
              </TransitionSeries.Sequence>
            </Fragment>
          )
        })}
      </TransitionSeries>
      <Music data={resolved} />
    </AbsoluteFill>
  )
}
