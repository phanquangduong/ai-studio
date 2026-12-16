import { Loader2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { cloneVoice, type Voice } from '@/api/tts'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface Props {
  clones: Voice[]
  onCloned: (voice: Voice) => void
  onUse: (voice: Voice) => void
  onDelete: (voice: Voice) => void
}

export default function CloneVoice({ clones, onCloned, onUse, onDelete }: Props) {
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const ready = name.trim() && file && !busy

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const voice = await cloneVoice(name.trim(), file)
      onCloned(voice)
      setName('')
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Clone giọng mới</CardTitle>
          <CardDescription>
            Tải lên một đoạn ghi âm rõ tiếng, ít ồn, khoảng 5–10 giây (WAV, FLAC, OGG hoặc MP3, tối đa 15 MB).
            Giọng được clone bằng VieNeu-TTS.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="clone-name">Tên giọng</Label>
              <Input id="clone-name" value={name} maxLength={40} placeholder="Ví dụ: Giọng của tôi"
                     onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="clone-file">File audio mẫu</Label>
              <Input id="clone-file" ref={fileRef} type="file" accept="audio/*,.wav,.flac,.ogg,.mp3"
                     className="h-9 cursor-pointer py-1"
                     onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
            <Button type="submit" size="lg" disabled={!ready}>
              {busy && <Loader2 className="animate-spin" />}
              {busy ? 'Đang clone giọng...' : 'Clone giọng'}
            </Button>
            {busy && (
              <p className="text-sm text-muted-foreground">
                Lần clone đầu tiên server phải tải model nên có thể mất vài phút.
              </p>
            )}
            {error && (
              <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Giọng đã clone</CardTitle>
        </CardHeader>
        <CardContent>
          {clones.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có giọng clone nào.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {clones.map((v) => (
                <li key={v.id}
                    className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
                  <span className="truncate text-sm font-medium">{v.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Button type="button" variant="outline" size="sm" onClick={() => onUse(v)}>
                      Dùng để đọc
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Xóa giọng ${v.label}`}
                            className="text-destructive hover:text-destructive" onClick={() => onDelete(v)}>
                      <Trash2 />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
