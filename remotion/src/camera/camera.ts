/** Preset camera. Trả về tâm nhìn (toạ độ thiết kế), độ zoom và điểm lấy nét. */
import { ease } from '../animation/pose'
import { actorPosition } from '../characters/animator'
import { resolveTime, type SceneTime } from '../engine/timeline'
import type { Scene, Shot } from '../schema'

export const W = 1920
export const H = 1080

export type Camera = { x: number; y: number; zoom: number; focus: number | null }

function targetPoint(shot: Shot, scene: Scene, time: SceneTime, t: number, heights: Record<string, number>) {
  if (!shot.target) return { x: W / 2, y: H / 2, head: H / 2 }
  if (typeof shot.target !== 'string') return { ...shot.target, head: shot.target.y }
  const actor = scene.characters.find((c) => c.id === shot.target)
  if (actor) {
    const p = actorPosition(actor, time, t)
    // con vật có chiều cao riêng; người dùng điểm nhìn mặc định
    const height = heights[actor.id]
    const [mid, head] = height ? [height * 0.45, height * 0.75] : [230, 400]
    return { x: p.x, y: p.y - mid * actor.scale, head: p.y - head * actor.scale }
  }
  const prop = scene.props.find((p) => p.id === shot.target)
  if (!prop) throw new Error(`Cảnh "${scene.id}": camera target "${shot.target}" không tồn tại`)
  return { ...prop.position, head: prop.position.y }
}

const mix = (a: number, b: number, p: number) => a + (b - a) * p

/** heights: chiều cao của những diễn viên không phải người (theo id trong cảnh) */
export function cameraAt(scene: Scene, time: SceneTime, t: number, heights: Record<string, number> = {}): Camera {
  const starts = scene.shots.map((s) => resolveTime(s.at, time))
  let i = 0
  starts.forEach((s, k) => { if (t >= s) i = k })
  const shot = scene.shots[i]
  const length = Math.max(0.5, (starts[i + 1] ?? time.seconds) - starts[i])
  const local = Math.max(0, t - starts[i])
  const raw = Math.min(1, local / length)
  const p = ease.easeInOut(raw)
  const k = shot.intensity
  const to = targetPoint(shot, scene, time, t, heights)
  const cam: Camera = { x: W / 2, y: H / 2, zoom: 1, focus: null }
  // đẩy nhẹ để khung hình không đứng chết
  const creep = 1 + 0.02 * raw

  switch (shot.preset) {
    case 'staticWide': break
    case 'medium': Object.assign(cam, { x: to.x, y: to.y, zoom: (1.45 + k * 0.2) * creep }); break
    case 'closeUp': Object.assign(cam, { x: to.x, y: to.head + 30, zoom: (2.1 + k * 0.3) * creep }); break
    case 'extremeCloseUp': Object.assign(cam, { x: to.x, y: to.head, zoom: (3 + k * 0.4) * creep }); break
    case 'dollyIn':
    case 'dollyOut': {
      const d = shot.preset === 'dollyIn' ? p : 1 - p
      Object.assign(cam, { x: mix(W / 2, to.x, d), y: mix(H / 2, to.y, d), zoom: 1 + d * k })
      break
    }
    case 'panLeft':
    case 'panRight': {
      const dir = shot.preset === 'panRight' ? 1 : -1
      Object.assign(cam, { x: to.x + dir * mix(-300, 300, p) * k, y: to.y, zoom: 1.35 })
      break
    }
    case 'tiltUp':
    case 'tiltDown': {
      const dir = shot.preset === 'tiltDown' ? 1 : -1
      Object.assign(cam, { x: to.x, y: to.y + dir * mix(-260, 260, p) * k, zoom: 1.45 })
      break
    }
    case 'tracking': Object.assign(cam, { x: to.x, y: to.y, zoom: 1.3 + k * 0.2 }); break
    case 'parallax': Object.assign(cam, { x: W / 2 + mix(-280, 280, p) * k, zoom: 1.18 }); break
    case 'focusTransition':
      // nét chuyển từ tiền cảnh về nhân vật
      Object.assign(cam, { x: to.x, y: to.y, zoom: 1.25, focus: mix(1.4, 1, Math.min(1, p * 1.6)) })
      break
    case 'shake': {
      const amp = 22 * k * Math.exp(-local * 2.2)
      Object.assign(cam, { x: W / 2 + Math.sin(local * 61) * amp, y: H / 2 + Math.sin(local * 47 + 1) * amp, zoom: 1.08 })
      break
    }
  }
  // không để lộ mép phông
  const halfW = W / 2 / cam.zoom
  const halfH = H / 2 / cam.zoom
  cam.x = Math.min(W + 60 - halfW, Math.max(halfW - 60, cam.x))
  cam.y = Math.min(H + 20 - halfH, Math.max(halfH - 20, cam.y))
  return cam
}

/** Biến đổi CSS cho một lớp ở độ sâu d (1 = mặt phẳng nhân vật). */
export function layerStyle(cam: Camera, depth: number): React.CSSProperties {
  const zoom = 1 + (cam.zoom - 1) * depth
  const x = W / 2 + (cam.x - W / 2) * depth
  const y = H / 2 + (cam.y - H / 2) * depth
  const blur = cam.focus === null ? 0 : Math.abs(depth - cam.focus) * 9
  return {
    position: 'absolute',
    inset: 0,
    transformOrigin: '0 0',
    transform: `translate(${W / 2}px, ${H / 2}px) scale(${zoom}) translate(${-x}px, ${-y}px)`,
    filter: blur > 0.6 ? `blur(${blur.toFixed(1)}px)` : undefined,
  }
}
