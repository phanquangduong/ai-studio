/**
 * Entry riêng cho ảnh duyệt tạo hình (scripts/review.ts). Không đăng ký trong src/Root.tsx để
 * Remotion Studio không hiện (và không xoá nhầm) composition nội bộ này.
 */
import { registerRoot, Still } from 'remotion'
import { Sheet, type SheetProps } from './Sheet'

registerRoot(() => (
  <Still id="Sheet" component={Sheet} width={1280} height={720} defaultProps={{ kind: 'environment', id: 'village' } as SheetProps} />
))
