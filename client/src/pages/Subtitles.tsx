import { CircleAlert, Download, FileAudio, Loader2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FALLBACK_LINE_MODES, fetchTranscribeOptions, modelLabel, transcribe,
  type Stage, type TranscribeOptions,
} from '@/api/transcribe'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { config } from '@/config'
import { cn } from '@/lib/utils'
import {
  downloadText, formatShort, toSrt, toTxt, toVtt,
  type Cue,
} from '@/utils/subtitle'

const LINE_MODE_HINTS: Record<string, string> = {
  segment: 'Giữ nguyên cách model tự chia câu. Dòng có thể dài hơn nhiều so với hai chế độ còn lại.',
  short: 'Dòng ngắn, dễ đọc trên màn hình điện thoại hoặc khi người nói nói nhanh.',
  medium: 'Dòng dài hơn, ít dòng hơn. Phù hợp video ngang hoặc người nói chậm.',
}

function baseName(filename: string): string {
  return filename.replace(/\.[^.]+$/, '') || 'subtitle'
}

export default function Subtitles() {
  const [options, setOptions] = useState<TranscribeOptions | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [language, setLanguage] = useState(config.subtitleLanguage)
  const [model, setModel] = useState('')
  const [lineMode, setLineMode] = useState('short')
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<Stage>('loading')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [cues, setCues] = useState<Cue[]>([])
  const [detected, setDetected] = useState<string | null>(null)
  const [mediaUrl, setMediaUrl] = useState<string | null>(null)
  const [mediaIsVideo, setMediaIsVideo] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const [dragging, setDragging] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const mediaRef = useRef<HTMLMediaElement | null>(null)

  useEffect(() => {
    fetchTranscribeOptions()
      .then((o) => {
        setOptions(o)
        setModel(o.default_model)
        if (o.default_line_mode) setLineMode(o.default_line_mode)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  // Giải phóng object URL cũ
  useEffect(() => () => { if (mediaUrl) URL.revokeObjectURL(mediaUrl) }, [mediaUrl])

  const lineModes = options?.line_modes ?? FALLBACK_LINE_MODES
  // Bảng id -> nhãn để các ô chọn hiện đúng tên
  const languageItems = useMemo(
    () => Object.fromEntries((options?.languages ?? []).map((l) => [l.id, l.name])),
    [options],
  )
  const modelItems = useMemo(
    () => Object.fromEntries((options?.models ?? []).map((m) => [m.id, modelLabel(m)])),
    [options],
  )
  const lineModeItems = useMemo(
    () => Object.fromEntries(lineModes.map((m) => [m.id, m.label])),
    [lineModes],
  )
  const languageName = languageItems[detected ?? ''] ?? detected

  function onPickFile(f: File | null) {
    setFile(f)
    setError(null)
    if (f && options && f.size > options.max_mb * 1024 * 1024) {
      setError(`File quá lớn (tối đa ${options.max_mb} MB).`)
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setProgress(0)
    setStage('loading')
    setError(null)
    try {
      const result = await transcribe(file, language, model, lineMode, { onStage: setStage, onProgress: setProgress }, ctrl.signal)
      setCues(result.cues)
      setDetected(result.language)
      setActiveIdx(-1)
      setMediaIsVideo(file.type.startsWith('video/'))
      setMediaUrl(URL.createObjectURL(file))
      if (result.cues.length === 0) setError('Không nhận dạng được lời nói nào trong file này.')
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  function updateCue(i: number, text: string) {
    setCues((cs) => cs.map((c, idx) => (idx === i ? { ...c, text } : c)))
  }

  function seek(cue: Cue) {
    const el = mediaRef.current
    if (!el) return
    el.currentTime = cue.start
    void el.play()
  }

  function onTimeUpdate() {
    const t = mediaRef.current?.currentTime ?? 0
    const idx = cues.findIndex((c) => t >= c.start && t < c.end)
    setActiveIdx((prev) => (prev === idx ? prev : idx))
  }

  function download(kind: 'srt' | 'vtt' | 'txt') {
    const name = baseName(file?.name ?? 'subtitle')
    if (kind === 'srt') downloadText(`${name}.srt`, toSrt(cues), 'application/x-subrip')
    else if (kind === 'vtt') downloadText(`${name}.vtt`, toVtt(cues), 'text/vtt')
    else downloadText(`${name}.txt`, toTxt(cues), 'text/plain')
  }

  const percent = Math.round(progress * 100)
  const tooBig = !!(file && options && file.size > options.max_mb * 1024 * 1024)

  const mediaProps = {
    src: mediaUrl ?? undefined,
    controls: true,
    onTimeUpdate,
    ref: mediaRef as React.RefObject<never>,
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tạo phụ đề</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tải lên file audio hoặc video, nhận dạng lời nói bằng faster-whisper chạy ngay trên máy bạn.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <label
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); onPickFile(e.dataTransfer.files?.[0] ?? null) }}
          className={cn(
            'relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-card p-8 text-center transition-colors hover:border-primary hover:bg-muted/50',
            dragging && 'border-primary bg-muted/50',
          )}
        >
          <Input type="file" className="sr-only"
                 accept="audio/*,video/*,.mp3,.wav,.m4a,.flac,.ogg,.mp4,.mkv,.webm,.mov"
                 onChange={(e) => onPickFile(e.target.files?.[0] ?? null)} />
          {file ? (
            <>
              <FileAudio className="size-8 text-primary" />
              <span className="text-sm"><strong className="font-medium">{file.name}</strong> · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
              <span className="text-xs text-muted-foreground">Bấm hoặc thả file khác để thay</span>
            </>
          ) : (
            <>
              <Upload className="size-8 text-muted-foreground" />
              <span className="text-sm font-medium">Chọn hoặc thả file audio/video vào đây</span>
              <span className="text-xs text-muted-foreground">MP3, WAV, M4A, MP4...</span>
            </>
          )}
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label>Ngôn ngữ</Label>
            <Select items={languageItems} value={language} onValueChange={(v) => v && setLanguage(v)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(options?.languages ?? []).map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label>Độ dài dòng</Label>
            <Select items={lineModeItems} value={lineMode} onValueChange={(v) => v && setLineMode(v)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {lineModes.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label>Model</Label>
            <Select items={modelItems} value={model} onValueChange={(v) => v && setModel(v)}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Chọn model" /></SelectTrigger>
              <SelectContent>
                {(options?.models ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{modelLabel(m)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          <p>Model nhỏ chạy nhanh nhưng dễ sai; model lớn chính xác hơn nhưng chậm hơn nhiều trên CPU.</p>
          <p>
            {LINE_MODE_HINTS[lineMode]}
            {lineMode !== 'segment' && ' Dòng có thể ngắn hơn mức này khi hết câu hoặc có quãng nghỉ.'}
          </p>
        </div>

        <Button type="submit" size="lg" className="h-10" disabled={loading || !file || tooBig || !model}>
          {loading && <Loader2 className="animate-spin" />}
          {loading
            ? (stage === 'loading' ? 'Đang tải model...' : `Đang nhận dạng... ${percent}%`)
            : 'Tạo phụ đề'}
        </Button>

        {loading && (
          <div className="flex items-center gap-3">
            <Progress value={stage === 'loading' ? 0 : percent} aria-label="Tiến độ" />
            <Button type="button" variant="link" size="sm" onClick={() => abortRef.current?.abort()}>Hủy</Button>
          </div>
        )}
        {loading && stage === 'loading' && (
          <p className="text-sm text-muted-foreground">
            Lần đầu dùng mỗi cỡ model, server phải tải model nên có thể mất vài phút.
          </p>
        )}
      </form>

      {error && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {mediaUrl && cues.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              Kết quả
              {languageName && <Badge variant="secondary">{languageName}</Badge>}
              <Badge variant="outline">{cues.length} dòng</Badge>
            </CardTitle>
            <div className="flex gap-2">
              {(['srt', 'vtt', 'txt'] as const).map((kind) => (
                <Button key={kind} type="button" variant="outline" size="sm" onClick={() => download(kind)}>
                  <Download /> .{kind}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {mediaIsVideo
              ? <video {...mediaProps} className="max-h-90 w-full rounded-lg bg-black" />
              : <audio {...mediaProps} className="w-full" />}

            <ul className="flex max-h-115 flex-col gap-1 overflow-y-auto pr-1">
              {cues.map((c, i) => (
                <li key={i}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border border-transparent p-1 transition-colors',
                      i === activeIdx && 'border-primary bg-muted',
                    )}>
                  <Button type="button" variant="outline" size="xs" title="Phát từ đây"
                          className="w-14 shrink-0 text-primary tabular-nums" onClick={() => seek(c)}>
                    {formatShort(c.start)}
                  </Button>
                  <Input value={c.text} onChange={(e) => updateCue(i, e.target.value)} aria-label={`Dòng ${i + 1}`} />
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">
              Bạn có thể sửa trực tiếp nội dung từng dòng trước khi tải xuống.
            </p>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
