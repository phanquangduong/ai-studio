import { AbsoluteFill, Img, staticFile } from 'remotion'
import { layerStyle, type Camera } from '../camera/camera'
import type { EnvLayer, Environment } from '../schema'

function Layer({ layer, cam, t }: { layer: EnvLayer; cam: Camera; t: number }) {
  return (
    <div style={layerStyle(cam, layer.depth)}>
      <Img
        src={staticFile(layer.asset)}
        style={{
          position: 'absolute',
          left: layer.x + (layer.drift ?? 0) * t,
          top: layer.y,
          width: layer.width,
          height: layer.height,
          transformOrigin: '50% 100%',
          transform: layer.sway ? `rotate(${Math.sin(t * 1.3 + layer.x) * layer.sway}deg)` : undefined,
        }}
      />
    </div>
  )
}

/** Lớp phía sau (depth <= 1) hoặc tiền cảnh (depth > 1). */
export function EnvironmentLayers({ env, cam, t, side }: { env: Environment; cam: Camera; t: number; side: 'back' | 'front' }) {
  return (
    <>
      {env.layers
        .filter((l) => (side === 'front' ? l.depth > 1 : l.depth <= 1))
        .map((l, i) => <Layer key={i} layer={l} cam={cam} t={t} />)}
    </>
  )
}

/** Lá rơi: vị trí là hàm thuần của thời gian. */
export function Leaves({ count, t }: { count: number; t: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const speed = 55 + ((i * 37) % 50)
        const y = ((i * 173 + t * speed) % 1240) - 80
        const x = ((i * 419) % 1920) + Math.sin(t * 1.1 + i) * 60
        return (
          <Img
            key={i}
            src={staticFile('assets/env/leaf.svg')}
            style={{ position: 'absolute', left: x, top: y, width: 34, transform: `rotate(${t * 70 + i * 50}deg)` }}
          />
        )
      })}
    </>
  )
}

/** Vân giấy phủ toàn khung. */
export function PaperGrain() {
  return (
    <AbsoluteFill style={{ mixBlendMode: 'multiply', opacity: 0.75, pointerEvents: 'none' }}>
      {Array.from({ length: 12 }, (_, i) => (
        <Img
          key={i}
          src={staticFile('assets/textures/paper.png')}
          style={{ position: 'absolute', left: (i % 4) * 512, top: Math.floor(i / 4) * 512, width: 512, height: 512 }}
        />
      ))}
    </AbsoluteFill>
  )
}
