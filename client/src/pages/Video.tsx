import { Check, Download, Film, Plus, RefreshCw, Shuffle, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  approve, approveAudio, approveStory, approveWritten, redoLine, saveLines, saveVoices, createStory, prepareStory, fetchProjects, fetchStatus, fetchStory, imageUrl, revoke, runJob, saveScript,
  saveShots, saveTheme, sceneJob, sceneVideoUrl, storyJob, videoUrl,
  type Job, type OnProgress, type Review, type Shot, type Theme, type ReviewItem, type Stage, type Story, type VideoProject, type VideoStatus,
} from '@/api/video'
import { AudioPanel } from '@/components/video/AudioPanel'
import { Stepper, STEPS } from '@/components/video/Stepper'
import { ClaudeTag } from '@/components/video/ClaudeTag'
import { ThemePanel } from '@/components/video/ThemePanel'
import { SceneTools } from '@/components/video/SceneTools'
import { WrittenBoard, WrittenScript } from '@/components/video/Written'
import { PlanPanel } from '@/components/video/Plan'
import { IdeaForm, ScriptEditor, StoryboardPanel } from '@/components/video/Story'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Running = { job: Job; progress: number; message: string; item?: string; stage?: Stage }

function StateBadge({ review }: { review: Review }) {
  if (review.approval === 'approved') return <Badge><Check /> Đã duyệt</Badge>
  if (review.approval === 'stale') return <Badge variant="destructive">Đã thay đổi, cần duyệt lại</Badge>
  return <Badge variant="outline">Chưa duyệt</Badge>
}

function JobProgress({ running }: { running: Running }) {
  const percent = Math.round(running.progress * 100)
  return (
    <div className="flex flex-col gap-2">
      <Progress value={percent} aria-label="Tiến độ" />
      <p className="text-sm text-muted-foreground">{percent}% · {running.message || 'Đang chuẩn bị...'}</p>
    </div>
  )
}

function ItemBadge({ item }: { item: ReviewItem }) {
  if (item.outdated) return <Badge variant="destructive">Ảnh cũ, cần tạo lại</Badge>
  if (item.state === 'approved') return <Badge><Check /> Đã duyệt</Badge>
  if (item.state === 'stale') return <Badge variant="destructive">Cần duyệt lại</Badge>
  return <Badge variant="outline">Chưa duyệt</Badge>
}

type Actions = {
  errorFor: { message: string; item?: string } | null
  busy: boolean
  running: Running | null
  onZoom: (item: ReviewItem & { src: string }) => void
  onApprove: (item: ReviewItem) => void
  onRevoke: (item: ReviewItem) => void
  onRender: (item: ReviewItem) => void
  /** chỉ nhân vật: vẽ lại theo yêu cầu */
  onDesign: (item: ReviewItem, sections: Record<string, string>) => void
  /** chỉ có ở phần tạo hình */
  onVariant?: (item: ReviewItem, reset: boolean) => void
}

function ImageCard({ item, src, stage, busy, running, onZoom, onApprove, onRevoke, onRender, onDesign, onVariant, errorFor }: Actions & {
  item: ReviewItem
  src: string
  stage: Stage
}) {
  const working = running?.item === item.file && running.stage === stage
  const approved = item.state === 'approved' && !item.outdated
  const isCharacter = stage === 'assets' && item.file.startsWith('character-')
  const [draft, setDraft] = useState<Record<string, string>>({})
  // chỉ những mục khác với mô tả đang dùng
  const edited = (item.sections ?? []).filter((s) => draft[s.key]?.trim() && draft[s.key].trim() !== s.value)
  const changes = Object.fromEntries(edited.map((s) => [s.key, draft[s.key].trim()]))
  return (
    <div className={`flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm ${approved ? 'border-primary' : ''}`}>
      <button type="button" className="relative" aria-label={`Phóng to ${item.label}`} onClick={() => onZoom({ ...item, src })}>
        <img src={src} alt={`${item.group} - ${item.label}`} loading="lazy" className="aspect-video w-full object-cover" />
        {working && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/60">
            <RefreshCw className="size-6 animate-spin text-white" />
          </span>
        )}
      </button>
      <div className="flex flex-1 flex-col gap-2 p-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-xs font-medium">{item.label}{item.variant ? ` · mẫu ${item.variant}` : ''}</span>
          <ItemBadge item={item} />
        </div>
        {item.text && <p className="text-xs whitespace-pre-line text-muted-foreground">{item.text}</p>}
        {errorFor?.item === item.file && <p role="alert" className="text-xs whitespace-pre-line text-destructive">{errorFor.message}</p>}
        {item.sections && (
          <details className="text-xs">
            <summary className="cursor-pointer font-medium">
              Sửa mô tả{edited.length > 0 && ` · đã sửa: ${edited.map((s) => s.label).join(', ')}`}
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              {item.sections.map((section) => (
                <label key={section.key} className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {section.label}
                    {section.colors?.map((c) => <span key={c} aria-hidden className="size-4 rounded border" style={{ backgroundColor: c }} />)}
                  </span>
                  <Textarea
                    className="min-h-10"
                    value={draft[section.key] ?? section.value}
                    maxLength={500}
                    disabled={busy}
                    onChange={(e) => setDraft({ ...draft, [section.key]: e.target.value })}
                  />
                </label>
              ))}
              <p className="text-muted-foreground">
                {item.sections.length > 1 ? 'Chỉ phần đã sửa được vẽ lại.' : 'Sửa mô tả thì cả hình được vẽ lại.'} Không sửa gì thì Tạo lại chỉ chụp lại hình.
                {item.custom && ' Hình nằm trong kho chung: dự án khác dùng nó cũng đổi theo.'}
              </p>
            </div>
          </details>
        )}
        <div className="mt-auto flex flex-wrap gap-1">
          {approved ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onRevoke(item)}>Bỏ duyệt</Button>
          ) : (
            <Button size="sm" disabled={busy || item.outdated} onClick={() => onApprove(item)}><Check /> Duyệt</Button>
          )}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => (edited.length ? onDesign(item, changes) : onRender(item))}>
            <RefreshCw /> Tạo lại
          </Button>
          {edited.length > 0 && <ClaudeTag />}
          {onVariant && !isCharacter && !item.custom && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onVariant(item, false)}><Shuffle /> Đổi mẫu</Button>
          )}
          {onVariant && !item.custom && (!!item.variant || item.designed) && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setDraft({}); onVariant(item, true) }}><Undo2 /> Bản gốc</Button>
          )}
        </div>
      </div>
    </div>
  )
}

function Gallery({ items, stage, src, tools, ...actions }: Actions & {
  items: ReviewItem[]
  stage: Stage
  src: (item: ReviewItem) => string
  /** công cụ riêng của một nhóm (một cảnh) */
  tools?: (group: string) => React.ReactNode
}) {
  const groups = [...new Set(items.map((i) => i.group))]
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{group}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.filter((i) => i.group === group).map((item) => (
              <ImageCard key={item.file} item={item} src={src(item)} stage={stage} {...actions} />
            ))}
          </div>
          {tools?.(group)}
        </div>
      ))}
    </div>
  )
}

export default function Video() {
  const [projects, setProjects] = useState<VideoProject[]>([])
  const [projectId, setProjectId] = useState('')
  const [status, setStatus] = useState<VideoStatus | null>(null)
  const [running, setRunning] = useState<Running | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** lỗi của một bước, hiện ngay tại thẻ đó */
  const [stageError, setStageError] = useState<{ stage: Stage; message: string; item?: string } | null>(null)
  const [sceneError, setSceneError] = useState<{ scene: string; message: string } | null>(null)
  /** Claude báo đã đổi gì sau khi sửa cảnh */
  const [sceneDone, setSceneDone] = useState<{ scene: string; message: string } | null>(null)
  const [zoomed, setZoomed] = useState<(ReviewItem & { src: string }) | null>(null)
  const [videoVersion, setVideoVersion] = useState(() => Date.now())
  const [story, setStory] = useState<Story | null>(null)
  const [creating, setCreating] = useState(false)
  /** bước người dùng tự chọn; null = bước đang làm dở */
  const [picked, setPicked] = useState<number | null>(null)

  const refresh = useCallback(async (id: string) => {
    setChecking(true)
    try {
      const [nextStatus, nextStory] = await Promise.all([fetchStatus(id), fetchStory(id)])
      setStory(nextStory)
      setStatus(nextStatus)
    } catch (err) {
      setStatus(null)
      setError((err as Error).message)
    } finally {
      setChecking(false)
    }
  }, [])

  const loadProjects = useCallback(async () => {
    setError(null)
    try {
      const list = await fetchProjects()
      setProjects(list)
      // mặc định không chọn dự án nào; chưa có dự án thì mở form tạo mới
      if (!list.length) setCreating(true)
    } catch (err) {
      setError((err as Error).message)
    }
  }, [])

  useEffect(() => { loadProjects() }, [loadProjects])
  useEffect(() => { if (projectId) refresh(projectId) }, [projectId, refresh])

  useEffect(() => {
    if (!zoomed) return
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setZoomed(null)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [zoomed])

  const fail = (message: string, stage?: Stage, item?: string) =>
    stage ? setStageError({ stage, message, item }) : setError(message)

  async function run(job: Job, item?: string, stage?: Stage, sections?: Record<string, string>) {
    setError(null)
    setStageError(null)
    setRunning({ job, item, stage, progress: 0, message: '' })
    try {
      await runJob(projectId, job, (progress, message) => setRunning({ job, item, stage, progress, message }), item, sections)
      if (job === 'render') setVideoVersion(Date.now())
    } catch (err) {
      fail((err as Error).message, stage, item)
    } finally {
      setRunning(null)
      await refresh(projectId)
    }
  }

  async function runScene(scene: string, action: 'preview' | 'edit' | 'undo' | 'shots', note?: string, shots?: Shot[]) {
    setError(null)
    setStageError(null)
    setSceneError(null)
    setSceneDone(null)
    setRunning({ job: 'scene', item: scene, progress: 0, message: '' })
    let message = ''
    try {
      const report: OnProgress = (progress, text) => {
        message = text
        setRunning({ job: 'scene', item: scene, progress, message: text })
      }
      if (action === 'shots') await saveShots(projectId, scene, shots!, report)
      else await sceneJob(projectId, scene, action, report, note)
      if (action === 'edit') setSceneDone({ scene, message })
    } catch (err) {
      setSceneError({ scene, message: (err as Error).message })
    } finally {
      setRunning(null)
      await refresh(projectId)
    }
  }

  /** lưu giọng mới rồi đọc lại ngay các câu bị ảnh hưởng */
  async function saveAndRead(voices: Record<string, string>) {
    setError(null)
    setChecking(true)
    try {
      await saveVoices(projectId, voices)
    } catch (err) {
      setError((err as Error).message)
      setChecking(false)
      return
    }
    await run('audio')
    setChecking(false)
  }

  async function redo(scene: string, line: number) {
    setError(null)
    setRunning({ job: 'audio', progress: 0, message: '' })
    try {
      await redoLine(projectId, scene, line, (progress, message) => setRunning({ job: 'audio', progress, message }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRunning(null)
      await refresh(projectId)
    }
  }

  async function applyTheme(theme: Theme) {
    setError(null)
    setStageError(null)
    setRunning({ job: 'review-assets', stage: 'assets', progress: 0, message: '' })
    try {
      await saveTheme(projectId, theme, (progress, message) => setRunning({ job: 'review-assets', stage: 'assets', progress, message }))
    } catch (err) {
      setStageError({ stage: 'assets', message: (err as Error).message })
    } finally {
      setRunning(null)
      await refresh(projectId)
    }
  }

  async function act(stage: Stage, action: () => Promise<unknown>) {
    setError(null)
    setStageError(null)
    setChecking(true)
    try {
      await action()
    } catch (err) {
      fail((err as Error).message, stage)
    }
    await refresh(projectId)
  }

  /** tác vụ của phần ý tưởng / kịch bản / storyboard */
  async function write(task: (onProgress: OnProgress) => Promise<unknown>) {
    setError(null)
    setRunning({ job: 'story', progress: 0, message: '' })
    try {
      await task((progress, message) => setRunning({ job: 'story', progress, message }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setRunning(null)
      if (projectId) await refresh(projectId)
    }
  }

  /** lưu / duyệt kịch bản: nhanh, không có tiến độ */
  async function update(action: () => Promise<unknown>) {
    setError(null)
    setChecking(true)
    try {
      await action()
    } catch (err) {
      setError((err as Error).message)
    }
    await refresh(projectId)
  }

  const open = (id: string) => {
    // Chọn lại đúng dự án đang mở: giữ nguyên, vì effect tải dữ liệu chỉ chạy khi projectId đổi
    if (id === projectId && !creating) return
    setStatus(null)
    setStory(null)
    setError(null)
    setStageError(null)
    setPicked(null)
    setSceneError(null)
    setSceneDone(null)
    setCreating(false)
    setProjectId(id)
  }

  const create = (idea: Parameters<typeof createStory>[0]) =>
    write(async (onProgress) => {
      const id = await createStory(idea, onProgress)
      setProjects(await fetchProjects())
      open(id)
      await refresh(id)
    })

  const busy = running !== null || checking
  const ready = status && !status.draft ? status : null
  const assetsApproved = ready?.assets.approval === 'approved'
  const canRender = assetsApproved && ready?.storyboard.approval === 'approved'
  const rendered = !!ready?.video && !ready.video.outdated

  // dự án viết tay không có kịch bản: coi ba bước đầu là đã xong
  const written = !creating && !story && !!ready
  const done = [
    written || !!story?.script,
    written ? !!ready?.written?.scriptApproved : !!story?.scriptApproved,
    written ? !!ready?.written?.boardApproved : !!story?.boardApproved,
    !!ready?.audioReady && !!ready?.audio?.approved,
    !!assetsApproved,
    ready?.storyboard.approval === 'approved',
    rendered,
    rendered,
  ]
  // duyệt âm thanh (và kịch bản / storyboard của dự án viết tay) không khoá các bước sau
  const first = done.findIndex((d, i) => !(i === 3 ? !!ready?.audioReady : d || (written && (i === 1 || i === 2))))
  const current = creating ? 0 : first < 0 ? STEPS.length - 1 : first
  const step = picked !== null && picked <= current ? picked : current
  const writing = running?.job === 'story' ? running : null

  function sceneTools(group: string) {
    const scene = ready?.scenes?.find((s) => s.group === group)
    if (!scene) return null
    const working = running?.job === 'scene' && running.item === scene.id ? running : null
    return (
      <SceneTools
        key={`${projectId}/${scene.id}`}
        scene={scene}
        src={scene.preview ? sceneVideoUrl(projectId, scene.id, scene.preview.version) : null}
        busy={busy}
        progress={working && <JobProgress running={working} />}
        error={sceneError?.scene === scene.id ? sceneError.message : null}
        done={sceneDone?.scene === scene.id ? sceneDone.message : null}
        onPreview={() => runScene(scene.id, 'preview')}
        onEdit={(note) => runScene(scene.id, 'edit', note)}
        onUndo={() => runScene(scene.id, 'undo')}
        onSaveShots={(shots) => runScene(scene.id, 'shots', undefined, shots)}
      />
    )
  }

  function reviewCard(stage: Stage, title: string, description: string, locked: string | null) {
    const review = ready![stage]
    const job: Job = `review-${stage}`
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">{title} <StateBadge review={review} /></CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {locked && <p className="text-sm text-muted-foreground">{locked}</p>}
          {review.items.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Đã duyệt {review.items.filter((i) => i.state === 'approved' && !i.outdated).length}/{review.total} ảnh.
            </p>
          )}
          {stage === 'assets' && ready?.theme && (
            <ThemePanel key={`${projectId}/${JSON.stringify(ready.theme.current)}`} theme={ready.theme} busy={busy} onSave={applyTheme} />
          )}
          <Gallery
            tools={stage === 'storyboard' ? sceneTools : undefined}
            items={review.items}
            stage={stage}
            src={(item) => imageUrl(projectId, stage, item.file, item.hash)}
            busy={busy || !!locked}
            running={running}
            onZoom={setZoomed}
            errorFor={stageError?.stage === stage ? stageError : null}
            onApprove={(item) => act(stage, () => approve(projectId, stage, item.file))}
            onRevoke={(item) => act(stage, () => revoke(projectId, stage, item.file))}
            onRender={(item) => run(job, item.file, stage)}
            onDesign={(item, sections) => run('design', item.file, stage, sections)}
            onVariant={stage === 'assets' ? (item, reset) => run(reset ? 'variant-reset' : 'variant', item.file, stage) : undefined}
          />
          {running?.stage === stage && <JobProgress running={running} />}
          {stageError?.stage === stage && (
            <Alert variant="destructive"><AlertDescription className="whitespace-pre-line">{stageError.message}</AlertDescription></Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy || !!locked} onClick={() => run(job, undefined, stage)}>
              <RefreshCw /> {review.items.length ? 'Tạo lại tất cả ảnh' : 'Tạo ảnh duyệt'}
            </Button>
            <Button
              disabled={busy || !!locked || !review.items.length || review.items.some((i) => i.outdated) || review.approval === 'approved'}
              onClick={() => act(stage, () => approve(projectId, stage))}
            >
              <Check /> Duyệt tất cả
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const stepCard = (title: React.ReactNode, description: string, children: React.ReactNode) => (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  )
  const handwritten = <p className="text-sm text-muted-foreground">Dự án này được viết tay trong project.json nên không lưu ý tưởng ban đầu.</p>

  function panel() {
    if (step === 0)
      return stepCard('1. Ý tưởng', 'Claude đọc chủ đề, bạn duyệt nhân vật và bối cảnh, rồi Claude viết kịch bản.',
        <>
          {story ? (
            <p className="text-sm whitespace-pre-line">{story.input.idea}
              <span className="text-muted-foreground">{'\n'}~{Math.round((story.input.seconds / 60) * 10) / 10} phút</span>
            </p>
          ) : written ? handwritten : <IdeaForm busy={busy} onCreate={create} />}
          {story && !story.script && (
            <PlanPanel
              key={story.plan.elements.map((e) => e.key + e.name + e.similar).join()}
              story={story}
              busy={busy}
              onApprove={(choices, descriptions) => { setPicked(null); write((p) => prepareStory(projectId, choices, descriptions, p)) }}
              onRevise={(note) => write((p) => storyJob(projectId, 'replan', note, p))}
            />
          )}
          {writing && <JobProgress running={writing} />}
        </>)
    if (step === 1)
      return stepCard('2. Kịch bản', story ? 'Sửa trực tiếp hoặc nhờ Claude sửa, rồi duyệt.' : 'Sửa lời thoại, rồi duyệt.',
        <>
          {story?.script ? (
            <ScriptEditor
              key={JSON.stringify(story.script)}
              story={{ ...story, script: story.script }}
              busy={busy}
              onSave={(script) => update(() => saveScript(projectId, script))}
              onApprove={() => { setPicked(null); update(() => approveStory(projectId, 'script')) }}
              onRevise={(note) => write((p) => storyJob(projectId, 'revise', note, p))}
            />
          ) : ready?.written ? (
            <WrittenScript
              key={`${projectId}/${JSON.stringify(ready.written.scenes.map((s) => s.lines))}`}
              written={ready.written}
              busy={busy}
              onSave={(scenes) => update(() => saveLines(projectId, scenes))}
              onApprove={() => update(() => approveWritten(projectId, 'script'))}
            />
          ) : null}
          {writing && <JobProgress running={writing} />}
        </>)
    if (step === 2)
      return stepCard('3. Storyboard', 'Dàn cảnh bằng chữ: ai đứng đâu, làm gì, máy quay nhìn đâu.',
        <>
          {story ? (
            <StoryboardPanel
              story={story}
              busy={busy}
              onBuild={(note) => write((p) => storyJob(projectId, 'build', note, p))}
              onApprove={() => { setPicked(null); update(() => approveStory(projectId, 'storyboard')) }}
            />
          ) : ready?.written ? (
            <WrittenBoard written={ready.written} busy={busy} onApprove={() => update(() => approveWritten(projectId, 'storyboard'))} />
          ) : null}
          {writing && <JobProgress running={writing} />}
        </>)
    if (!ready) return null
    if (step === 3)
      return stepCard(
        <>4. Giọng đọc {!ready.audioReady ? <Badge variant="outline">Cần tạo</Badge>
          : ready.audio?.approved ? <Badge><Check /> Đã duyệt</Badge> : <Badge variant="outline">Chưa duyệt</Badge>}</>,
        `Giọng đọc tạo bằng VieNeu-TTS theo lời thoại, chọn giọng cho từng nhân vật.${ready.seconds && ready.audioReady ? ` Video dài ${ready.seconds.toFixed(1)} giây.` : ''}`,
        ready.audio ? (
          <AudioPanel
            key={projectId}
            projectId={projectId}
            audio={ready.audio}
            busy={busy}
            progress={running?.job === 'audio' && <JobProgress running={running} />}
            error={error}
            onGenerate={() => { setPicked(3); run('audio') }}
            onSaveVoices={(voices) => { setPicked(3); saveAndRead(voices) }}
            onRedo={(scene, line) => { setPicked(3); redo(scene, line) }}
            onApprove={() => { setPicked(3); update(() => approveAudio(projectId)) }}
          />
        ) : <p className="text-sm text-muted-foreground">Server đang chạy bản cũ, hãy tải lại trang.</p>)
    if (step === 4) return reviewCard('assets', '5. Hình ảnh', 'Nhân vật, background và đạo cụ. Bấm vào ảnh để phóng to.', null)
    if (step === 5) return reviewCard('storyboard', '6. Dựng cảnh', 'Mỗi góc máy một khung hình đã dựng, kèm lời thoại. Dưới mỗi cảnh có nút xem thử và ô yêu cầu sửa.', null)
    if (step === 6)
      return stepCard(
        <>7. Ráp & phụ đề {ready.video?.outdated && <Badge variant="outline">Video hiện có không khớp nội dung mới nhất</Badge>}</>,
        'Ghép cảnh, chuyển cảnh, giọng đọc, nhạc và phụ đề (tự tạo theo lời thoại) thành video. Render trên CPU có thể mất vài phút.',
        <>
          {running?.job === 'render' && <JobProgress running={running} />}
          <div>
            <Button disabled={busy || !canRender} onClick={() => { setPicked(null); run('render') }}><Film /> Render video</Button>
          </div>
        </>)
    return stepCard('8. Xuất bản', 'Xem lại và tải video.',
      <>
        <video key={videoVersion} controls preload="metadata" className="w-full rounded-lg border" src={videoUrl(projectId, videoVersion)} />
        <div>
          <a className={buttonVariants({ variant: 'outline' })} href={videoUrl(projectId, videoVersion, true)}>
            <Download /> Tải MP4
          </a>
        </div>
      </>)
  }

  return (
    <section className="flex flex-col gap-5">
      <Stepper done={done} current={current} active={step} onSelect={setPicked} />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <div className="flex gap-2">
        <Select
          items={Object.fromEntries(projects.map((p) => [p.id, p.title]))}
          value={creating ? '' : projectId}
          onValueChange={(v) => open(v as string)}
          disabled={running !== null}
        >
          <SelectTrigger className="w-full" aria-label="Dự án video">
            <SelectValue placeholder={creating ? 'Dự án mới' : 'Chọn dự án'} />
          </SelectTrigger>
          <SelectContent>
            {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" disabled={busy} onClick={() => { open(''); setCreating(true) }}>
          <Plus /> Dự án mới
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Tải lại"
          disabled={busy}
          onClick={() => { setError(null); if (projectId) refresh(projectId); else loadProjects() }}
        >
          <RefreshCw className={checking ? 'animate-spin' : ''} />
        </Button>
      </div>

      {error && <Alert variant="destructive"><AlertDescription className="whitespace-pre-line">{error}</AlertDescription></Alert>}
      {checking && !status && !creating && <p className="text-sm text-muted-foreground">Đang đọc dự án...</p>}
      {ready && ready.errors.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription className="whitespace-pre-line">{ready.errors.join('\n')}</AlertDescription>
        </Alert>
      )}

      {!projectId && !creating && !error && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Chọn một dự án ở trên, hoặc bấm “Dự án mới” để bắt đầu.
        </p>
      )}

      {(creating || status) && panel()}

      {zoomed && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-6" onClick={() => setZoomed(null)}>
          <Button variant="secondary" size="icon" className="absolute top-4 right-4" aria-label="Đóng"><X /></Button>
          <img src={zoomed.src} alt={zoomed.label} className="max-h-[75vh] w-full max-w-5xl rounded-lg object-contain" />
          <p className="text-center text-sm whitespace-pre-line text-white">
            {zoomed.group} · {zoomed.label}{zoomed.text ? `\n${zoomed.text}` : ''}
          </p>
        </div>
      )}
      </div>
    </section>
  )
}
