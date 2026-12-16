/** Duyệt từng ảnh: mỗi lần duyệt gắn với vân tay của đúng nội dung đã xem. */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { buildJobs, STAGES, type Job, type Stage } from './jobs'
import { manifestPath, readJson, validate } from './lib'

export { STAGES, type Stage }
export type ReviewItem = { group: string; label: string; file: string; text?: string; hash: string }
export type State = 'none' | 'approved' | 'stale'

export const reviewDir = (id: string, stage: Stage) => `out/review/${id}/${stage}`
export const loadItems = (id: string, stage: Stage): ReviewItem[] => {
  const file = `${reviewDir(id, stage)}/index.json`
  return existsSync(file) ? (readJson(file) as { items: ReviewItem[] }).items : []
}

const approvalPath = (id: string) => `projects/${id}/approval.json`
type Approvals = { items?: Record<string, string> }
const loadApprovals = (id: string) => (existsSync(approvalPath(id)) ? (readJson(approvalPath(id)) as Approvals) : {})
const save = (id: string, approvals: Approvals) => writeFileSync(approvalPath(id), JSON.stringify(approvals, null, 2) + '\n')

/** Các ảnh hiện cần có; rỗng nếu dự án chưa đủ điều kiện (lỗi asset / thiếu giọng). */
function safeJobs(id: string, stage: Stage): Job[] | null {
  try {
    if (stage === 'storyboard' && validate(id).length) return null
    return buildJobs(id, stage)
  } catch {
    return null
  }
}

export function review(id: string, stage: Stage) {
  const jobs = safeJobs(id, stage)
  const approved = loadApprovals(id).items ?? {}
  const current = new Map(jobs?.map((j) => [j.file, j.hash]))
  const rendered = loadItems(id, stage)
  const items = rendered
    // bỏ ảnh của cảnh / góc máy không còn nữa
    .filter((i) => !jobs || current.has(i.file))
    .map((item) => {
      const record = approved[`${stage}/${item.file}`]
      const state: State = !record ? 'none' : record === current.get(item.file) ? 'approved' : 'stale'
      return { ...item, state, outdated: item.hash !== current.get(item.file) }
    })
  const done = !!jobs && jobs.length > 0 && jobs.every((j) => approved[`${stage}/${j.file}`] === j.hash)
  const approval: State = done ? 'approved' : items.some((i) => i.state === 'stale') ? 'stale' : 'none'
  return { approval, items, total: jobs?.length ?? items.length }
}

/** Duyệt một ảnh, hoặc tất cả ảnh đang có (file = undefined). */
export function approve(id: string, stage: Stage, file?: string) {
  const { items, total } = review(id, stage)
  const targets = file ? items.filter((i) => i.file === file) : items
  if (!targets.length) throw new Error('Chưa có ảnh duyệt. Hãy tạo ảnh duyệt trước.')
  if (!file && items.length < total) throw new Error('Còn thiếu ảnh. Hãy tạo ảnh duyệt trước.')
  if (targets.some((i) => i.outdated)) throw new Error('Nội dung đã đổi sau khi tạo ảnh. Hãy tạo lại ảnh đó.')
  if (stage === 'storyboard' && review(id, 'assets').approval !== 'approved') throw new Error('Cần duyệt hết phần tạo hình trước.')
  const approvals = loadApprovals(id)
  const map = { ...approvals.items }
  for (const t of targets) map[`${stage}/${t.file}`] = t.hash
  save(id, { ...approvals, items: map })
}

export function revoke(id: string, stage: Stage, file: string) {
  const approvals = loadApprovals(id)
  const map = { ...approvals.items }
  delete map[`${stage}/${file}`]
  save(id, { ...approvals, items: map })
}

/** Vân tay của cả video: kịch bản, giọng và mọi khung storyboard. */
export function videoHash(id: string) {
  return createHash('sha1')
    .update(readFileSync(`projects/${id}/project.json`))
    .update(readFileSync(manifestPath(id)))
    .update(buildJobs(id, 'storyboard').map((j) => j.hash).join())
    .digest('hex')
    .slice(0, 16)
}

export function assertApproved(id: string) {
  const names = { assets: 'tạo hình', storyboard: 'dựng cảnh' }
  const pending = STAGES.filter((s) => review(id, s).approval !== 'approved').map((s) => names[s])
  if (pending.length)
    throw new Error(`Chưa duyệt hết ${pending.join(' và ')}. Duyệt ở trang Video, hoặc: npm run review / npm run approve.`)
}
