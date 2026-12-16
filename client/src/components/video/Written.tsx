/** Kịch bản và storyboard của dự án viết tay (không tạo từ ý tưởng). */
import { Check, Save } from 'lucide-react'
import { useState } from 'react'
import type { Written } from '@/api/video'
import { BoardList } from '@/components/video/Story'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

export function WrittenScript({ written, busy, onSave, onApprove }: {
  written: Written
  busy: boolean
  onSave: (scenes: Record<string, string[]>) => void
  onApprove: () => void
}) {
  const [draft, setDraft] = useState(() => written.scenes.map((s) => s.lines.map((l) => l.text)))
  // chỉ gửi những cảnh có sửa
  const changed = written.scenes.flatMap((s, i) => (s.lines.some((l, j) => l.text !== draft[i][j]) ? [[s.id, draft[i]] as const] : []))
  const empty = draft.some((lines) => lines.some((t) => !t.trim()))
  const edit = (scene: number, line: number, text: string) =>
    setDraft(draft.map((lines, i) => (i === scene ? lines.map((t, j) => (j === line ? text : t)) : lines)))

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Sửa được nội dung từng câu (không thêm, bớt câu). Câu đã sửa phải tạo lại giọng đọc ở bước 4.
      </p>
      {written.scenes.map((scene, s) => (
        <div key={scene.id} className="flex flex-col gap-2 rounded-lg border p-3">
          <h3 className="text-sm font-medium">Cảnh {s + 1} · {scene.id}</h3>
          {scene.lines.length === 0 && <p className="text-sm text-muted-foreground">Cảnh không có lời thoại.</p>}
          {scene.lines.map((line, i) => (
            <label key={i} className="flex items-start gap-2 text-sm">
              <span className="w-24 shrink-0 pt-1.5">{line.speaker}</span>
              <Textarea className="min-h-8 py-1" value={draft[s][i]} maxLength={500} disabled={busy}
                onChange={(e) => edit(s, i, e.target.value)} />
            </label>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={busy || !changed.length || empty} onClick={() => onSave(Object.fromEntries(changed))}>
          <Save /> Lưu thay đổi
        </Button>
        <Button disabled={busy || !!changed.length || written.scriptApproved} onClick={onApprove}>
          <Check /> {written.scriptApproved ? 'Đã duyệt kịch bản' : 'Duyệt kịch bản'}
        </Button>
        {changed.length > 0 && <span className="text-sm text-muted-foreground">Lưu trước khi duyệt.</span>}
      </div>
    </div>
  )
}

export function WrittenBoard({ written, busy, onApprove }: { written: Written; busy: boolean; onApprove: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <BoardList scenes={written.scenes} />
      <p className="text-sm text-muted-foreground">Muốn đổi cách dàn cảnh, dùng ô "Sửa cảnh" ở bước 6.</p>
      <div>
        <Button disabled={busy || written.boardApproved} onClick={onApprove}>
          <Check /> {written.boardApproved ? 'Đã duyệt storyboard' : 'Duyệt storyboard'}
        </Button>
      </div>
    </div>
  )
}
