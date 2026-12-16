import { Img, staticFile } from 'remotion'
import type { Joint, Pose, JointName } from '../animation/pose'
import type { Rig } from '../schema'

type Part = Rig['parts'][number]

const css = (j: Joint | undefined) =>
  j ? `translate(${j.x}px, ${j.y}px) rotate(${j.rot}deg) scale(${j.sx}, ${j.sy})` : undefined

function PartView({ part, rig, base, pose, origin }: {
  part: Part
  rig: Rig
  base: string
  pose: Pose
  /** điểm trên ảnh của parent mà attach tính từ đó */
  origin: [number, number]
}) {
  const [w, h] = part.size
  const variant = part.id === 'eyes' ? pose.eyes : part.id === 'mouth' ? pose.mouth : undefined
  return (
    <div
      style={{
        position: 'absolute',
        left: origin[0] + part.attach[0] - part.pivot[0],
        top: origin[1] + part.attach[1] - part.pivot[1],
        width: w,
        height: h,
        zIndex: part.z,
        transformOrigin: `${part.pivot[0]}px ${part.pivot[1]}px`,
        transform: css(pose.joints[part.id as JointName]),
      }}
    >
      {part.file && <Img src={staticFile(base + part.file)} style={{ position: 'absolute', width: w, height: h }} />}
      {part.variants &&
        Object.entries(part.variants).map(([name, file]) => (
          <Img
            key={name}
            src={staticFile(base + file)}
            style={{ position: 'absolute', width: w, height: h, opacity: name === variant ? 1 : 0 }}
          />
        ))}
      {rig.parts
        .filter((c) => c.parent === part.id)
        .map((c) => <PartView key={c.id} part={c} rig={rig} base={base} pose={pose} origin={[0, 0]} />)}
    </div>
  )
}

/** Con rối ghép từ các file SVG theo rig.json. (x, y) là điểm chân chạm đất. */
export function Character({ id, rig, pose, x, y, scale, flip }: {
  id: string
  rig: Rig
  pose: Pose
  x: number
  y: number
  scale: number
  flip: boolean
}) {
  const base = `assets/characters/${id}/`
  const lift = Math.max(0, -pose.joints.root.y)
  const shadow = rig.bounds ? Math.max(70, rig.bounds.w * 0.7) : 210
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
      {/* bóng tiếp xúc, nhỏ lại khi nhảy */}
      <div
        style={{
          position: 'absolute',
          left: -shadow / 2,
          top: -14,
          width: shadow,
          height: 36,
          borderRadius: '50%',
          background: 'rgba(60,34,14,0.3)',
          filter: 'blur(5px)',
          transform: `scale(${Math.max(0.55, 1 - lift / 250)})`,
        }}
      />
      <div style={{ position: 'absolute', transform: flip ? 'scaleX(-1)' : undefined, transformOrigin: '0 0' }}>
        <div style={{ position: 'absolute', transformOrigin: '0 0', transform: css(pose.joints.root) }}>
          {rig.parts
            .filter((p) => p.parent === null)
            .map((p) => <PartView key={p.id} part={p} rig={rig} base={base} pose={pose} origin={[0, 0]} />)}
        </div>
      </div>
    </div>
  )
}
