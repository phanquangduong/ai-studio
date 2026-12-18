import { Check, ImagePlus, Plus, RefreshCw, Save, Sparkles, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { BoardScene, Idea, RefImage, Script, Story } from '@/api/video'
import { ClaudeTag } from '@/components/video/ClaudeTag'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'


const MAX_MINUTES = 30
const MAX_IMAGES = 4

/** Thu nhỏ về tối đa 1280px, JPEG: đủ để Claude nhìn rõ mà không nặng. */
async function toJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export function IdeaForm({ busy, onCreate }: { busy: boolean; onCreate: (idea: Idea) => void }) {
  const [idea, setIdea] = useState('')
  const [minutes, setMinutes] = useState('1')
  /** data URL JPEG của các ảnh minh họa */
  const [images, setImages] = useState<string[]>([])
  const [imageError, setImageError] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const value = Number(minutes.replace(',', '.'))
  const validLength = Number.isFinite(value) && value >= 1 / 3 && value <= MAX_MINUTES
  async function addImages(files: FileList | null) {
    setImageError(null)
    const picked = [...(files ?? [])].filter((f) => f.type.startsWith('image/')).slice(0, MAX_IMAGES - images.length)
    try {
      const added = await Promise.all(picked.map(toJpeg))
      setImages((list) => [...list, ...added])
    } catch {
      setImageError('Không đọc được ảnh này. Hãy thử file JPG hoặc PNG.')
    }
    if (picker.current) picker.current.value = ''
  }
  const refs: RefImage[] = images.map((url) => ({ type: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) }))
  return (
    <div className="flex flex-col gap-3">
      <Textarea className="max-h-96" value={idea} disabled={busy} aria-label="Ý tưởng"
        placeholder="Ví dụ: Cuộc sống của cung nữ thời Thanh: tuyển tú nữ năm 13 tuổi, quy tắc trong cung và vì sao nhiều người không bao giờ được ra khỏi cung."
        onChange={(e) => setIdea(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">Độ dài
          <Input className="w-24" type="number" inputMode="decimal" min={0.5} max={MAX_MINUTES} step={0.5} value={minutes}
            disabled={busy} aria-invalid={!validLength} onChange={(e) => setMinutes(e.target.value)} />
          phút
        </label>
        {!validLength && <span className="text-destructive">Nhập từ 0,5 đến {MAX_MINUTES} phút</span>}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => addImages(e.target.files)} />
          <Button type="button" variant="outline" disabled={busy || images.length >= MAX_IMAGES} onClick={() => picker.current?.click()}>
            <ImagePlus /> Thêm ảnh minh họa
          </Button>
          <span className="text-sm text-muted-foreground">Tối đa {MAX_IMAGES} ảnh. Claude xem ảnh để vẽ nhân vật và bối cảnh cho giống.</span>
        </div>
        {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
        {images.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {images.map((src, i) => (
              <li key={src.slice(-40) + i} className="relative">
                <img src={src} alt={`Ảnh minh họa ${i + 1}`} className="size-24 rounded-lg border object-cover" />
                <button type="button" aria-label={`Bỏ ảnh ${i + 1}`} disabled={busy}
                  className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-destructive text-white shadow"
                  onClick={() => setImages((list) => list.filter((_, n) => n !== i))}>
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Claude liệt kê nhân vật, bối cảnh, đạo cụ đúng theo nội dung để bạn duyệt trước khi vẽ và viết kịch bản.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || !validLength || idea.trim().length < 5} onClick={() => onCreate({ idea: idea.trim(), seconds: Math.round(value * 60), audience: '', ...(refs.length && { images: refs }) })}>
          <Sparkles /> Phân tích nội dung
        </Button>
        <ClaudeTag />
      </div>
    </div>
  )
}

export function ScriptEditor({ story, busy, onSave, onApprove, onRevise }: {
  story: Story & { script: Script }
  busy: boolean
  onSave: (script: Script) => void
  onApprove: () => void
  onRevise: (note: string) => void
}) {
  const [script, setScript] = useState(story.script)
  const [note, setNote] = useState('')
  const dirty = JSON.stringify(script) !== JSON.stringify(story.script)
  const speakers = [{ key: 'ke', name: 'Người kể' }, ...script.characters]

  const edit = (change: (draft: Script) => void) => {
    const draft = structuredClone(script)
    change(draft)
    setScript(draft)
  }
  // nhóm giọng như ô chọn giọng ở Text to Speech; dự án cũ chưa có nhóm thì hiện một danh sách
  const voiceGroups = [...story.voices.reduce((map, v) => {
    const group = v.group ?? ''
    return map.set(group, [...(map.get(group) ?? []), v])
  }, new Map<string, Story['voices']>())]
  const voiceItems = Object.fromEntries(story.voices.map((v) => [v.id, v.label]))
  const speakerItems = Object.fromEntries(speakers.map((p) => [p.key, p.name]))
  const voiceSelect = (value: string, label: string, onChange: (voice: string) => void) => (
    <Select items={voiceItems} value={value} disabled={busy} onValueChange={(v) => v && onChange(v as string)}>
      <SelectTrigger className="w-full min-w-0 flex-1" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>
        {voiceGroups.map(([group, items]) => (
          <SelectGroup key={group}>
            {group && <SelectLabel>{group}</SelectLabel>}
            {items.map((v) => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div className="flex flex-col gap-4">
      {story.script.note && <Alert><AlertDescription>{story.script.note}</AlertDescription></Alert>}
      <label className="flex flex-col gap-1 text-sm">Tên video
        <Input value={script.title} disabled={busy} onChange={(e) => edit((d) => { d.title = e.target.value })} />
      </label>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Nhân vật và giọng đọc</h3>
        <div className="flex items-center gap-2 text-sm">
          <span className="w-40 shrink-0">Người kể</span>
          {voiceSelect(script.narratorVoice, 'Giọng người kể', (v) => edit((d) => { d.narratorVoice = v }))}
        </div>
        {script.characters.map((c, i) => (
          <div key={c.key} className="flex items-center gap-2">
            <Input className="w-40 shrink-0" aria-label="Tên nhân vật" value={c.name} disabled={busy}
              onChange={(e) => edit((d) => { d.characters[i].name = e.target.value })} />
            {voiceSelect(c.voice, `Giọng của ${c.name}`, (v) => edit((d) => { d.characters[i].voice = v }))}
          </div>
        ))}
      </div>

      {script.scenes.map((scene, s) => (
        <div key={s} className="flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Cảnh {s + 1} · {story.names[scene.setting] ?? scene.setting}</h3>
            <Button size="icon-sm" variant="ghost" aria-label={`Xoá cảnh ${s + 1}`} disabled={busy || script.scenes.length < 2}
              onClick={() => edit((d) => { d.scenes.splice(s, 1) })}><Trash2 /></Button>
          </div>
          <Input aria-label={`Nhãn thời gian / địa điểm cảnh ${s + 1}`} placeholder="Nhãn góc màn hình, ví dụ: NĂM 1718 (để trống nếu không cần)"
            value={scene.label ?? ''} maxLength={40} disabled={busy}
            onChange={(e) => edit((d) => { d.scenes[s].label = e.target.value })} />
          <Textarea className="min-h-10 text-muted-foreground" aria-label={`Nội dung cảnh ${s + 1}`} value={scene.summary} disabled={busy}
            onChange={(e) => edit((d) => { d.scenes[s].summary = e.target.value })} />
          {scene.lines.map((line, i) => (
            <div key={i} className="flex items-start gap-2">
              <Select items={speakerItems} value={line.speaker} disabled={busy}
                onValueChange={(v) => v && edit((d) => { d.scenes[s].lines[i].speaker = v as string })}>
                <SelectTrigger className="w-40 shrink-0" aria-label="Người nói"><SelectValue /></SelectTrigger>
                <SelectContent>{speakers.map((p) => <SelectItem key={p.key} value={p.key}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
              <Textarea className="min-h-8 py-1" aria-label="Lời thoại" value={line.text} disabled={busy}
                onChange={(e) => edit((d) => { d.scenes[s].lines[i].text = e.target.value })} />
              <Button size="icon-sm" variant="ghost" aria-label="Xoá câu" disabled={busy}
                onClick={() => edit((d) => { d.scenes[s].lines.splice(i, 1) })}><Trash2 /></Button>
            </div>
          ))}
          <div>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => edit((d) => { d.scenes[s].lines.push({ speaker: 'ke', text: '' }) })}>
              <Plus /> Thêm câu
            </Button>
          </div>
        </div>
      ))}

      <label className="flex flex-col gap-1 text-sm">Bài học cuối video (để trống nếu không cần)
        <Input value={script.moral} disabled={busy} onChange={(e) => edit((d) => { d.moral = e.target.value })} />
      </label>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy || !dirty} onClick={() => onSave(script)}><Save /> Lưu thay đổi</Button>
        <Button disabled={busy || dirty || story.scriptApproved} onClick={onApprove}>
          <Check /> {story.scriptApproved ? 'Đã duyệt kịch bản' : 'Duyệt kịch bản'}
        </Button>
      </div>

      <div className="flex flex-col gap-2 border-t pt-3">
        <Textarea className="min-h-10" value={note} maxLength={1000} disabled={busy} aria-label="Yêu cầu sửa kịch bản"
          placeholder="Nhờ Claude sửa, ví dụ: cảnh 2 ngắn lại, thêm một câu hài cho người em." onChange={(e) => setNote(e.target.value)} />
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={busy || dirty || !note.trim()} onClick={() => onRevise(note.trim())}><Sparkles /> Sửa theo yêu cầu</Button>
          <ClaudeTag />
          {dirty && <span className="text-sm text-muted-foreground">Lưu thay đổi trước.</span>}
        </div>
      </div>
    </div>
  )
}

const SHOTS: Record<string, string> = {
  staticWide: 'toàn cảnh', medium: 'trung cảnh', closeUp: 'cận cảnh', extremeCloseUp: 'đặc tả', dollyIn: 'đẩy máy vào',
  dollyOut: 'kéo máy ra', panLeft: 'lia trái', panRight: 'lia phải', tiltUp: 'ngước lên', tiltDown: 'chúc xuống',
  tracking: 'bám theo', parallax: 'trượt nhiều lớp', focusTransition: 'chuyển tiêu điểm', shake: 'rung máy',
}
const ACTIONS: Record<string, string> = {
  wave: 'vẫy tay', point: 'chỉ tay', raiseHand: 'giơ tay', nod: 'gật đầu', shakeHead: 'lắc đầu', shrug: 'nhún vai',
  reach: 'với tay', happy: 'vui', sad: 'buồn', angry: 'giận', surprised: 'ngạc nhiên', confused: 'bối rối',
  laughing: 'cười', scared: 'sợ', walk: 'đi', jump: 'nhảy', fall: 'ngã', bounce: 'nhún', turnAround: 'quay người',
  headTurn: 'quay đầu', talk: 'nói', idle: 'đứng yên', breathing: 'thở', blink: 'chớp mắt',
}
const side = (x: number) => (x < 700 ? 'trái' : x > 1220 ? 'phải' : 'giữa')

/** Storyboard dạng chữ, chỉ để xem. */
export function BoardList({ scenes }: { scenes: BoardScene[] }) {
  return (
    <>
      {scenes.map((scene, s) => (
        <div key={scene.id} className="flex flex-col gap-1.5 rounded-lg border p-3 text-sm">
          <h3 className="font-medium">Cảnh {s + 1} · {scene.setting}</h3>
          <p>
            <span className="text-muted-foreground">Trên sân: </span>
            {[
              ...scene.characters.map((c) =>
                `${c.name} (${side(c.x)}${c.enters ? ', đi vào' : ''}${c.actions.length ? `: ${c.actions.map((a) => ACTIONS[a] ?? a).join(', ')}` : ''})`),
              ...scene.props,
            ].join('; ') || 'không có nhân vật'}
          </p>
          <p>
            <span className="text-muted-foreground">Góc máy: </span>
            {scene.shots.map((t) =>
              `${SHOTS[t.preset] ?? t.preset}${t.target ? ` ${t.target}` : ''}${t.line === null ? '' : ` (câu ${t.line + 1})`}`).join(' → ')}
          </p>
          <ol className="list-decimal pl-5 text-muted-foreground">
            {scene.lines.map((l, i) => <li key={i}>{l.speaker}: {l.text}</li>)}
          </ol>
        </div>
      ))}
    </>
  )
}

export function StoryboardPanel({ story, busy, onBuild, onApprove }: {
  story: Story
  busy: boolean
  onBuild: (note: string) => void
  onApprove: () => void
}) {
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-3">
      {story.boardStale && (
        <Alert variant="destructive"><AlertDescription>Kịch bản đã đổi sau khi dựng storyboard. Hãy tạo lại.</AlertDescription></Alert>
      )}
      {story.board && <BoardList scenes={story.board} />}
      <Textarea className="min-h-10" value={note} maxLength={1000} disabled={busy} aria-label="Yêu cầu dàn cảnh"
        placeholder="Yêu cầu về dàn cảnh (không bắt buộc), ví dụ: quay cận người cha khi dặn con." onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy} onClick={() => onBuild(note.trim())}>
          <RefreshCw /> {story.board ? 'Tạo lại storyboard' : 'Tạo storyboard'}
        </Button>
        <ClaudeTag />
        {story.board && (
          <Button disabled={busy || story.boardStale || story.boardApproved} onClick={onApprove}>
            <Check /> {story.boardApproved ? 'Đã duyệt storyboard' : 'Duyệt storyboard'}
          </Button>
        )}
      </div>
    </div>
  )
}
