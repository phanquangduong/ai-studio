import { Composition } from 'remotion'
import { loadMovie, type MovieProps } from './engine/load'
import { Movie } from './engine/Movie'

/** Dự án trống để Studio mở được; dự án thật được nạp qua input props (render-video.ts). */
const placeholder: MovieProps = {
  project: {
    version: 1,
    project: { id: 'trong', title: 'Chưa chọn dự án' },
    cast: { ke: { name: 'Người kể', voice: '-' } },
    scenes: [{ id: 'canh-1', environment: 'paper', duration: 3, titles: [{ kind: 'title', text: 'Chưa chọn dự án' }] }],
  },
  manifest: { lines: {} },
}

/** "Movie" render mọi dự án JSON (đổi qua input props). */
export const Root = () => (
  <>
    <Composition
      id="Movie"
      component={Movie}
      defaultProps={placeholder}
      calculateMetadata={loadMovie}
      durationInFrames={1}
      fps={30}
      width={1280}
      height={720}
    />
  </>
)
