import { Film, Undo2, Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { SceneInfo, Shot } from '@/api/video'
import { ClaudeTag } from '@/components/video/ClaudeTag'
import { ShotEditor } from '@/components/video/ShotEditor'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

/** Xem thử và yêu cầu sửa riêng một cảnh. */
export function SceneTools({ scene, src, busy, progress, error, done, onPreview, onEdit, onUndo, onSaveShots }: {
  scene: SceneInfo
  src: string | null
  busy: boolean
  progress: React.ReactNode
  error: string | null
  done: string | null
  onPreview: () => void
  onEdit: (note: string) => void
  onUndo: () => void
  onSaveShots: (shots: Shot[]) => void
}) {
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      {src && (
        <>
          {scene.preview?.outdated && <Badge variant="outline">Bản xem thử cũ, bấm Xem thử cảnh để cập nhật</Badge>}
          <video key={src} controls preload="metadata" className="w-full rounded-lg border" src={src} />
        </>
      )}
      {scene.shots && <ShotEditor key={JSON.stringify(scene.shots)} scene={scene} busy={busy} onSave={onSaveShots} />}
      <Textarea
        className="min-h-10 text-sm"
        aria-label={`Yêu cầu sửa ${scene.group}`}
        placeholder="Yêu cầu sửa cảnh này, ví dụ: quay cận mặt khi Thầy Hai nói"
        value={note}
        maxLength={1000}
        disabled={busy}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" disabled={busy} onClick={onPreview}><Film /> Xem thử cảnh</Button>
        <Button size="sm" variant="outline" disabled={busy || !note.trim()} onClick={() => onEdit(note.trim())}>
          <Wand2 /> Sửa cảnh
        </Button>
        <ClaudeTag />
        {scene.undo && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={onUndo}><Undo2 /> Hoàn tác lần sửa</Button>
        )}
      </div>
      {progress}
      {done && <p className="text-xs text-muted-foreground">{done}</p>}
      {error && <p role="alert" className="text-xs whitespace-pre-line text-destructive">{error}</p>}
    </div>
  )
}
