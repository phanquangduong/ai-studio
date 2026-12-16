/** Bảng ảnh duyệt tạo hình: một nhân vật (nhiều biểu cảm), một background hoặc một đạo cụ. */
import { AbsoluteFill } from 'remotion'
import { emptyPose, type Eyes, type Mouth, type Pose } from '../animation/pose'
import { Character } from '../characters/Character'
import { EnvironmentLayers, PaperGrain } from '../environments/Environment'
import { ENVIRONMENTS } from '../environments/library'
import { LIBRARY } from '../engine/library'
import { PROPS } from '../engine/props'
import { useFonts } from '../motion/fonts'
import { HAND } from '../motion/Titles'
import type { Rig } from '../schema'

export type SheetProps = { kind: 'character' | 'environment' | 'prop'; id: string; rig?: Rig }

const FACES: { label: string; eyes: Eyes; mouth: Mouth; brow: number; arm: number }[] = [
  { label: 'Bình thường', eyes: 'open', mouth: 'closed', brow: 0, arm: 0 },
  { label: 'Vui', eyes: 'happy', mouth: 'smile', brow: -4, arm: 25 },
  { label: 'Ngạc nhiên', eyes: 'wide', mouth: 'o', brow: 0, arm: 45 },
  { label: 'Tức giận', eyes: 'open', mouth: 'frown', brow: 20, arm: 15 },
]

function facePose(f: (typeof FACES)[number], animal: boolean): Pose {
  const pose = emptyPose()
  pose.eyes = f.eyes
  pose.mouth = f.mouth
  pose.joints.browL.rot = f.brow
  pose.joints.browR.rot = -f.brow
  // chân trước con vật không giơ như tay người
  pose.joints.armL.rot = animal ? 0 : f.arm
  pose.joints.armR.rot = animal ? 0 : -f.arm
  return pose
}

const PROP_VIEW: Record<string, { x: number; y: number; scale: number }> = {
  elephant: { x: 645, y: 670, scale: 1 },
  tree: { x: 640, y: 680, scale: 1 },
  basket: { x: 640, y: 560, scale: 3 },
}

export function Sheet({ kind, id, rig }: SheetProps) {
  useFonts()
  if (kind === 'environment') {
    const cam = { x: 960, y: 540, zoom: 1, focus: null }
    return (
      <AbsoluteFill>
        <div style={{ position: 'absolute', width: 1920, height: 1080, transformOrigin: '0 0', transform: 'scale(0.6667)' }}>
          <EnvironmentLayers env={ENVIRONMENTS[id]} cam={cam} t={0} side="back" />
          <EnvironmentLayers env={ENVIRONMENTS[id]} cam={cam} t={0} side="front" />
          <PaperGrain />
        </div>
      </AbsoluteFill>
    )
  }
  const Prop = kind === 'prop' ? PROPS[id] : null
  const made = LIBRARY.props[id]
  const fit = made ? Math.min(2.5, 900 / made.width, 560 / made.height) : 1
  const view = PROP_VIEW[id]
    ?? (made ? { x: 640 - (made.x + made.width / 2) * fit, y: 660 - (made.y + made.height) * fit, scale: fit } : { x: 640, y: 600, scale: 1 })
  // con vật: thu cho vừa bốn ô
  const box = rig?.bounds
  const size = box ? Math.min(1, 285 / box.w, 500 / box.h) : 0.95
  return (
    <AbsoluteFill style={{ background: '#f4e7c6' }}>
      {Prop && (
        <div style={{ position: 'absolute', left: view.x, top: view.y, transform: `scale(${view.scale})`, transformOrigin: '0 0' }}>
          <Prop t={0} time={{ id: '', from: 0, frames: 1, seconds: 1, transitionFrames: 0, lines: [] }} />
        </div>
      )}
      {rig &&
        FACES.map((f, i) => (
          <div key={f.label}>
            <Character id={id} rig={rig} pose={facePose(f, !!box)} x={175 + i * 310 - (box ? (box.x + box.w / 2) * size : 0)} y={600} scale={size} flip={false} />
            <div style={{ position: 'absolute', left: 30 + i * 310, width: 290, top: 630, textAlign: 'center', fontFamily: HAND, fontSize: 40, color: '#3a2416' }}>
              {f.label}
            </div>
          </div>
        ))}
      <PaperGrain />
    </AbsoluteFill>
  )
}
