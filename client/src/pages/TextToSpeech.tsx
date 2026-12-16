import { CircleAlert, Download, Loader2, Volume2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  deleteVoice, fetchEngines, fetchVoices, synthesize,
  type Engine, type Voice,
} from '@/api/tts'
import CloneVoice from '@/components/CloneVoice'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { config } from '@/config'
import { cn } from '@/lib/utils'

const MAX_CHARS = config.maxChars
const SPEED_MARKS = [0.5, 1, 1.5, 2]
const CLONE_ENGINE = 'vieneu'
const SAMPLE_TEXT = config.sampleText
// Thẻ cảm xúc của VieNeu (thử nghiệm). Chỉ model này hiểu các thẻ này.
const EMOTION_ENGINE = 'vieneu'
const EMOTION_TAGS = ['[cười]', '[thở dài]', '[hắng giọng]']

type Tab = 'speak' | 'clone'

export default function TextToSpeech() {
  const [tab, setTab] = useState<Tab>('speak')
  const [engines, setEngines] = useState<Engine[]>([])
  const [voices, setVoices] = useState<Voice[]>([])
  const [engineId, setEngineId] = useState(config.defaultEngine)
  const [voiceByEngine, setVoiceByEngine] = useState<Record<string, string>>({ kokoro: config.defaultVoiceKokoro })
  const [text, setText] = useState(SAMPLE_TEXT[config.defaultEngine] ?? '')
  const [speed, setSpeed] = useState(config.defaultSpeed)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    Promise.all([fetchEngines(), fetchVoices()])
      .then(([e, v]) => { setEngines(e); setVoices(v) })
      .catch((e: Error) => setError(e.message))
  }, [])

  // Giải phóng object URL cũ
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl) }, [audioUrl])
  useEffect(() => {
    if (!loading) return
    const t0 = Date.now()
    setElapsed(0)
    const id = setInterval(() => setElapsed((Date.now() - t0) / 1000), 200)
    return () => clearInterval(id)
  }, [loading])

  const engine = engines.find((e) => e.id === engineId)
  const engineVoices = useMemo(() => voices.filter((v) => v.engine === engineId), [voices, engineId])
  const voiceId = voiceByEngine[engineId] ?? engineVoices[0]?.id ?? ''
  const clones = useMemo(() => voices.filter((v) => v.engine === CLONE_ENGINE && v.custom), [voices])

  // Nhóm giọng theo `group`, và bảng id -> nhãn để ô chọn hiện đúng tên giọng
  const groups = useMemo(() => {
    const map = new Map<string, Voice[]>()
    for (const v of engineVoices) map.set(v.group, [...(map.get(v.group) ?? []), v])
    return [...map.entries()]
  }, [engineVoices])
  const voiceItems = useMemo(
    () => Object.fromEntries(engineVoices.map((v) => [v.id, v.label])),
    [engineVoices],
  )

  /** Chèn thẻ cảm xúc tại vị trí con trỏ (hoặc thay phần đang bôi đen). */
  function insertTag(tag: string) {
    const el = textRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const before = text.slice(0, start)
    const after = text.slice(end)
    const lead = before && !/\s$/.test(before) ? ' ' : ''
    const trail = after && !/^[\s.,!?;:]/.test(after) ? ' ' : ''
    const inserted = `${lead}${tag}${trail}`
    if (before.length + inserted.length + after.length > MAX_CHARS) return
    setText(before + inserted + after)
    const caret = before.length + inserted.length
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(caret, caret)
    })
  }

  function selectVoice(id: string) {
    setVoiceByEngine((m) => ({ ...m, [engineId]: id }))
  }

  function selectEngine(id: string) {
    // Nếu người dùng chưa sửa văn bản mẫu thì đổi sang văn bản mẫu của model mới
    if (text === SAMPLE_TEXT[engineId] && SAMPLE_TEXT[id]) setText(SAMPLE_TEXT[id])
    setEngineId(id)
  }

  function useVoice(voice: Voice) {
    setVoiceByEngine((m) => ({ ...m, [voice.engine]: voice.id }))
    selectEngine(voice.engine)
    setTab('speak')
  }

  function onCloned(voice: Voice) {
    setVoices((vs) => [voice, ...vs])
    setVoiceByEngine((m) => ({ ...m, [voice.engine]: voice.id }))
  }

  async function onDeleteClone(voice: Voice) {
    if (!window.confirm(`Xóa giọng clone "${voice.label}"?`)) return
    try {
      await deleteVoice(voice.engine, voice.id)
      setVoices((vs) => vs.filter((v) => v.id !== voice.id))
      setVoiceByEngine((m) => {
        if (m[voice.engine] !== voice.id) return m
        const rest = { ...m }
        delete rest[voice.engine]
        return rest
      })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setProgress(0)
    setError(null)
    try {
      const blob = await synthesize({ text, engine: engineId, voice: voiceId, speed }, setProgress, ctrl.signal)
      setAudioUrl(URL.createObjectURL(blob))
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  // Server chỉ báo tiến độ sau mỗi đoạn; giữa các mốc đó ước lượng theo thời gian (tiệm cận 90%).
  const tau = Math.max(3, text.length / 12)
  const estimate = 0.9 * (1 - Math.exp(-elapsed / tau))
  const percent = loading ? Math.min(99, Math.round(Math.max(progress, estimate) * 100)) : Math.round(progress * 100)

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Text to Speech</h1>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="speak">Đọc văn bản</TabsTrigger>
          <TabsTrigger value="clone">Clone giọng</TabsTrigger>
        </TabsList>

        {error && (
          <Alert variant="destructive" className="mt-2">
            <CircleAlert />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* keepMounted: giữ nguyên văn bản và audio khi chuyển tab */}
        <TabsContent value="speak" keepMounted className="mt-2 flex flex-col gap-5">
          <div role="radiogroup" aria-label="Model" className="grid gap-3 sm:grid-cols-2">
            {engines.map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={e.id === engineId}
                      onClick={() => selectEngine(e.id)}
                      className={cn(
                        'flex flex-col gap-0.5 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted',
                        e.id === engineId && 'border-primary ring-1 ring-primary',
                      )}>
                <span className="font-medium">{e.name}</span>
                <span className="text-xs text-muted-foreground">{e.description}</span>
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="flex flex-col gap-5">
            <div className="relative">
              <Textarea
                ref={textRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={6}
                maxLength={MAX_CHARS}
                placeholder="Nhập văn bản..."
                className="resize-y pb-7"
              />
              <span className="pointer-events-none absolute right-3 bottom-2 text-xs text-muted-foreground">
                {text.length} / {MAX_CHARS}
              </span>
            </div>

            {engineId === EMOTION_ENGINE && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">Chèn cảm xúc (thử nghiệm):</span>
                {EMOTION_TAGS.map((tag) => (
                  <Button key={tag} type="button" variant="outline" size="xs" className="rounded-full"
                          onClick={() => insertTag(tag)}>
                    {tag}
                  </Button>
                ))}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label>Giọng đọc</Label>
                <Select items={voiceItems} value={voiceId} onValueChange={(v) => v && selectVoice(v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Chọn giọng" />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map(([group, items]) => (
                      <SelectGroup key={group}>
                        <SelectLabel>{group}</SelectLabel>
                        {items.map((v) => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {engine?.supports_speed ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Label>Tốc độ</Label>
                    <span className="text-sm text-muted-foreground">{speed.toFixed(1)}x</span>
                  </div>
                  <Slider
                    min={0.5} max={2} step={0.5} value={[speed]} aria-label="Tốc độ"
                    onValueChange={(v) => setSpeed(Array.isArray(v) ? v[0] : (v as number))}
                    className="py-2"
                  />
                  <div className="flex justify-between">
                    {SPEED_MARKS.map((m) => (
                      <button type="button" key={m} onClick={() => setSpeed(m)}
                              className={cn(
                                'text-xs text-muted-foreground transition-colors hover:text-foreground',
                                m === speed && 'font-semibold text-primary',
                              )}>
                        {m}x
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="self-end text-sm text-muted-foreground">
                  {engine?.name} chưa hỗ trợ chỉnh tốc độ đọc.
                </p>
              )}
            </div>

            <Button type="submit" size="lg" className="h-10" disabled={loading || !text.trim() || !voiceId}>
              {loading ? <Loader2 className="animate-spin" /> : <Volume2 />}
              {loading ? `Đang tạo giọng nói... ${percent}%` : 'Tạo giọng nói'}
            </Button>

            {loading && (
              <div className="flex items-center gap-3">
                <Progress value={percent} aria-label="Tiến độ" />
                <Button type="button" variant="link" size="sm" onClick={() => abortRef.current?.abort()}>
                  Hủy
                </Button>
              </div>
            )}
            {loading && progress === 0 && elapsed > 8 && engineId === 'vieneu' && (
              <p className="text-sm text-muted-foreground">
                Lần đầu dùng VieNeu, server phải tải model nên có thể mất vài phút.
              </p>
            )}
          </form>

          {audioUrl && (
            <Card>
              <CardContent className="flex flex-wrap items-center gap-3">
                <audio src={audioUrl} controls autoPlay className="min-w-0 flex-1" />
                <a href={audioUrl} download="speech.wav" className={buttonVariants({ variant: 'outline' })}>
                  <Download /> Tải xuống
                </a>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="clone" keepMounted className="mt-2">
          <CloneVoice clones={clones} onCloned={onCloned} onUse={useVoice} onDelete={onDeleteClone} />
        </TabsContent>
      </Tabs>
    </section>
  )
}
