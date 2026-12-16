import { Composition } from 'remotion'
import manifest from '../projects/thay-boi-xem-voi/audio-manifest.json'
import project from '../projects/thay-boi-xem-voi/project.json'
import { loadMovie, type MovieProps } from './engine/load'
import { Movie } from './engine/Movie'

/** "Movie" render mọi dự án JSON; mặc định là dự án demo (đổi qua input props). */
export const Root = () => (
  <>
    <Composition
      id="Movie"
      component={Movie}
      defaultProps={{ project, manifest } as MovieProps}
      calculateMetadata={loadMovie}
      durationInFrames={1}
      fps={30}
      width={1280}
      height={720}
    />
  </>
)
