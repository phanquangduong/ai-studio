import { Check, Plus, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { BoardScene, Idea, Script, Story } from '@/api/video'
import { ClaudeTag } from '@/components/video/ClaudeTag'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const SELECT = 'h-8 rounded-lg border border-input bg-background px-2 text-sm disabled:opacity-50'

export function IdeaForm({ busy, onCreate }: { busy: boolean; onCreate: (idea: Idea) => void }) {
  const [idea, setIdea] = useState('')
  const [seconds, setSeconds] = useState(60)
  const [audience, setAudience] = useState('trẻ em')
  return (
    <div className="flex flex-col gap-3">
      <Textarea className="max-h-96" value={idea} disabled={busy} aria-label="Ý tưởng"
        placeholder="Ví dụ: người cha dặn hai con đào vườn tìm kho báu, nhờ vậy vườn cây sai quả."
        onChange={(e) => setIdea(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">Độ dài
          <select className={SELECT} value={seconds} disabled={busy} onChange={(e) => setSeconds(Number(e.target.value))}>
            {[30, 45, 60, 90, 120].map((s) => <option key={s} value={s}>~{s} giây</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">Khán giả
          <Input className="w-40" value={audience} maxLength={100} disabled={busy} onChange={(e) => setAudience(e.target.value)} />
        </label>
      </div>
      <p className="text-sm text-muted-foreground">
        Claude liệt kê nhân vật, bối cảnh, đạo cụ đúng như trong truyện để bạn duyệt trước khi vẽ và viết kịch bản.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || idea.trim().length < 5} onClick={() => onCreate({ idea: idea.trim(), seconds, audience })}>
          <Sparkles /> Phân tích truyện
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
  const voiceSelect = (value: string, label: string, onChange: (voice: string) => void) => (
    <select className={`${SELECT} min-w-0 flex-1`} aria-label={label} value={value} disabled={busy} onChange={(e) => onChange(e.target.value)}>
      {story.voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
    </select>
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
          <Textarea className="min-h-10 text-muted-foreground" aria-label={`Nội dung cảnh ${s + 1}`} value={scene.summary} disabled={busy}
            onChange={(e) => edit((d) => { d.scenes[s].summary = e.target.value })} />
          {scene.lines.map((line, i) => (
            <div key={i} className="flex items-start gap-2">
              <select className={`${SELECT} w-32 shrink-0`} aria-label="Người nói" value={line.speaker} disabled={busy}
                onChange={(e) => edit((d) => { d.scenes[s].lines[i].speaker = e.target.value })}>
                {speakers.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
              </select>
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
