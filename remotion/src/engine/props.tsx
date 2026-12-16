/** Đạo cụ dùng lại được. Thêm đạo cụ mới: thêm một mục vào PROPS. */
import { Img, staticFile } from 'remotion'
import { LIBRARY } from './library'
import type { SceneTime } from './timeline'

type PropView = (p: { t: number; time: SceneTime }) => React.ReactNode

const img = (file: string, x: number, y: number, w: number, h: number, transform?: string, origin?: string) => (
  <Img src={staticFile(`assets/props/${file}.svg`)} style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform, transformOrigin: origin }} />
)

/** Gốc (0,0) là điểm giữa dưới chân. Voi ghép từ nhiều mảnh cử động riêng, mặt quay sang trái. */
const Elephant: PropView = ({ t }) => (
  <>
    {img('elephant/body', -300, -540, 760, 560, `scaleY(${1 + Math.sin(t * 1.8) * 0.008})`, '50% 100%')}
    <div style={{ position: 'absolute', left: -470, top: -600, transformOrigin: '270px 250px', transform: `rotate(${Math.sin(t * 0.8) * 2.5}deg)` }}>
      {img('elephant/trunk', -6, 210, 240, 420, `rotate(${Math.sin(t * 1.4) * 7}deg)`, '150px 40px')}
      {img('elephant/head', 0, 0, 380, 400)}
      {img('elephant/tusk', 20, 270, 200, 220, `scaleX(-1) rotate(${Math.sin(t * 0.8) * 2}deg)`, '40px 20px')}
      {img('elephant/ear', 205, 40, 300, 360, `rotate(${Math.sin(t * 2.3) * 7}deg) scaleX(${1 - Math.abs(Math.sin(t * 2.3)) * 0.08})`, '60px 60px')}
    </div>
  </>
)

export const PROPS: Record<string, PropView> = {
  elephant: Elephant,
  tree: ({ t }) => img('tree', -210, -620, 420, 620, `rotate(${Math.sin(t * 0.9) * 0.6}deg)`, '50% 100%'),
  basket: () => img('basket', -75, -110, 150, 120),
  // đạo cụ trong kho chung: một ảnh, có thể đung đưa nhẹ
  ...Object.fromEntries(
    Object.entries(LIBRARY.props).map(([id, p]): [string, PropView] => [
      id,
      ({ t }) => (
        <Img
          src={staticFile(p.file)}
          style={{
            position: 'absolute', left: p.x, top: p.y, width: p.width, height: p.height,
            transformOrigin: '50% 100%', transform: p.sway ? `rotate(${Math.sin(t * 0.9) * 0.6}deg)` : undefined,
          }}
        />
      ),
    ]),
  ),
}

