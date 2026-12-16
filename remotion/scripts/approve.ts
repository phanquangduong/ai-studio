/** npm run approve -- <dự án> --stage=assets|storyboard [--item=<file ảnh>] [--revoke] */
import { approve, revoke, STAGES, type Stage } from './approval'
import { die, flag, projectId } from './lib'

const id = projectId()
const stage = flag('stage') as Stage
const item = flag('item')
if (!STAGES.includes(stage)) die('Cần --stage=assets hoặc --stage=storyboard')

if (process.argv.includes('--revoke')) {
  if (!item) die('--revoke cần --item=<file ảnh>')
  revoke(id, stage, item)
} else {
  approve(id, stage, item)
}
console.log(`Xong: ${stage}${item ? `/${item}` : ''} của "${id}"`)
