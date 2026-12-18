/** Đạo cụ dùng lại được. Thêm đạo cụ mới: thêm một mục vào PROPS. */
import { Img, staticFile } from 'remotion'
import { LIBRARY } from './library'
import type { SceneTime } from './timeline'

type PropView = (p: { t: number; time: SceneTime }) => React.ReactNode

const img = (file: string, x: number, y: number, w: number, h: number, transform?: string, origin?: string) => (
  <Img src={staticFile(`assets/props/${file}.svg`)} style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform, transformOrigin: origin }} />
)

export const PROPS: Record<string, PropView> = {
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

