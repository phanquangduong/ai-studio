/** Bước âm thanh: chọn giọng từng nhân vật, nghe thử, nghe lại từng câu và duyệt. */
import { Check, Mic, Play, RefreshCw, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchVoices, synthesize, type Voice } from '@/api/tts'
import { lineAudioUrl, type AudioState } from '@/api/video'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'

export function AudioPanel({ projectId, audio, busy, progress, error, onGenerate, onSaveVoices, onRedo, onApprove }: {
  projectId: string
  audio: AudioState
  busy: boolean
  progress: React.ReactNode
  error: string | null
  onGenerate: () => void
  onSaveVoices: (voices: Record<string, string>) => void
  onRedo: (scene: string, index: number) => void
  onApprove: () => void
}) {
  const [voices, setVoices] = useState<Voice[]>([])
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [sampling, setSampling] = useState<string | null>(null)
  const [voiceError, setVoiceError] = useState<string | null>(null)

  useEffect(() => {
    fetchVoices()
      .then((list) => setVoices(list.filter((v) => v.engine === 'vieneu')))
      .catch((e: Error) => setVoiceError(e.message))
  }, [])

  const changed = Object.fromEntries(audio.cast.filter((c) => draft[c.key] && draft[c.key] !== c.voice).map((c) => [c.key, draft[c.key]]))
  const dirty = Object.keys(changed).length > 0
  const missing = audio.lines.filter((l) => !l.ready).length
  const scenes = [...new Set(audio.lines.map((l) => l.scene))]
  const voiceName = (v: Voice) => `${v.label}${v.custom ? ' (giọng clone)' : ''}`
  const voiceItems = Object.fromEntries(voices.map((v) => [v.id, voiceName(v)]))
  const groups = [...new Set(voices.map((v) => v.group))]

  async function sample(key: string, voice: string) {
    const text = audio.lines.find((l) => l.speaker === key)?.text.slice(0, 200)
    if (!text) return
    setSampling(key)
    setVoiceError(null)
    try {
      const blob = await synthesize({ text, engine: 'vieneu', voice, speed: 1 }, () => {})
      const url = URL.createObjectURL(blob)
      const player = new Audio(url)
      player.onended = () => URL.revokeObjectURL(url)
      await player.play()
    } catch (e) {
      setVoiceError((e as Error).message)
    } finally {
      setSampling(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Giọng theo nhân vật</h3>
        {audio.cast.map((c) => {
          const value = draft[c.key] ?? c.voice
          return (
            <div key={c.key} className="flex items-center gap-2 text-sm">
              <span className="w-28 shrink-0">{c.name}</span>
              <Select items={{ [c.voice]: c.voice, ...voiceItems }} value={value} disabled={busy}
                onValueChange={(v) => v && setDraft({ ...draft, [c.key]: v })}>
                <SelectTrigger className="min-w-0 flex-1" aria-label={`Giọng của ${c.name}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((group) => (
                    <SelectGroup key={group}>
                      <SelectLabel>{group}</SelectLabel>
                      {voices.filter((v) => v.group === group).map((v) => <SelectItem key={v.id} value={v.id}>{voiceName(v)}</SelectItem>)}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" disabled={busy || sampling !== null} onClick={() => sample(c.key, value)}>
                {sampling === c.key ? <RefreshCw className="animate-spin" /> : <Play />} Nghe thử
              </Button>
            </div>
          )
        })}
        {voiceError && <p role="alert" className="text-sm text-destructive">{voiceError}</p>}
        {dirty && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={busy} onClick={() => onSaveVoices(changed)}><Save /> Lưu giọng và đọc lại</Button>
            <span className="text-sm text-muted-foreground">Ảnh dựng cảnh ở bước 6 sẽ cần duyệt lại.</span>
          </div>
        )}
      </div>

      {scenes.map((scene) => {
        const lines = audio.lines.filter((l) => l.scene === scene)
        return (
          <div key={scene} className="flex flex-col gap-2 rounded-lg border p-3">
            <h3 className="text-sm font-medium">Cảnh {lines[0].sceneNumber} · {scene}</h3>
            {lines.map((line) => (
              <div key={line.index} className="flex flex-col gap-1.5 text-sm">
                <p><span className="text-muted-foreground">{line.name}: </span>{line.text}</p>
                <div className="flex items-center gap-2">
                  {line.file
                    ? <audio controls preload="none" className="h-8 min-w-0 flex-1 dark:[color-scheme:dark]" src={lineAudioUrl(projectId, line.file, line.version)} />
                    : <span className="flex-1 text-muted-foreground">Chưa có giọng đọc</span>}
                  {!line.ready && line.file && <span className="text-destructive">Bản cũ</span>}
                  <Button size="sm" variant="ghost" disabled={busy || !line.ready} onClick={() => onRedo(line.scene, line.index)}>
                    <RefreshCw /> Đọc lại
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )
      })}

      {progress}
      {error && <p role="alert" className="text-sm whitespace-pre-line text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy || !missing} onClick={onGenerate}>
          <Mic /> Tạo giọng đọc{missing ? ` (${missing} câu)` : ''}
        </Button>
        <Button disabled={busy || !!missing || dirty || audio.approved} onClick={onApprove}>
          <Check /> {audio.approved ? 'Đã duyệt âm thanh' : 'Duyệt âm thanh'}
        </Button>
      </div>
    </div>
  )
}
