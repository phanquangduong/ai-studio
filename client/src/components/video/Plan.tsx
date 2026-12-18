import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { libraryImageUrl, type AssetType, type LibraryItem, type PlanElement, type Story } from '@/api/video'
import { ClaudeTag } from '@/components/video/ClaudeTag'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

const GROUPS: { type: AssetType; label: string }[] = [
  { type: 'character', label: 'Nhân vật' },
  { type: 'environment', label: 'Bối cảnh' },
  { type: 'prop', label: 'Đạo cụ' },
]
const KINDS = { human: 'Người', creature: 'Con vật', none: '' }
const NEW = 'new'

/** Mục đã có hình tương tự thì để trống, bắt người dùng tự chọn dùng lại hay tạo mới. */
const initial = (e: PlanElement) => (e.created || !e.similar ? NEW : '')

function Thumb({ item }: { item: LibraryItem }) {
  if (!item.thumb) return null
  return (
    <img src={libraryImageUrl(item.type, item.id)} alt={item.name} loading="lazy" className="w-40 shrink-0 rounded-md border" />
  )
}

export function PlanPanel({ story, busy, onApprove, onRevise }: {
  story: Story
  busy: boolean
  onApprove: (choices: Record<string, string>, descriptions: Record<string, string>) => void
  onRevise: (note: string) => void
}) {
  const { elements, note: planNote } = story.plan
  const [choices, setChoices] = useState<Record<string, string>>(() => Object.fromEntries(elements.map((e) => [e.key, initial(e)])))
  const [descriptions, setDescriptions] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')

  const waiting = elements.filter((e) => !choices[e.key])
  const drawing = elements.filter((e) => choices[e.key] === NEW && !e.created)

  function row(e: PlanElement) {
    const options = story.library.filter((i) => i.type === e.type)
    const similar = options.find((i) => i.id === e.similar)
    const chosen = options.find((i) => i.id === choices[e.key])
    const labels: Record<string, string> = {
      [NEW]: e.created ? 'Hình mới (đã vẽ)' : 'Tạo mới',
      ...Object.fromEntries(options.map((i) => [i.id, `Dùng lại: ${i.name}${i.id === e.similar ? ' (tương tự)' : ''}`])),
    }
    return (
      <div key={e.key} className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{e.name}</span>
          {KINDS[e.kind] && <Badge variant="outline">{KINDS[e.kind]}</Badge>}
          {similar ? <Badge variant="secondary">Kho có hình tương tự</Badge> : <Badge variant="destructive">Chưa có trong kho</Badge>}
        </div>
        {similar && (
          <div className="flex flex-wrap items-start gap-3">
            <Thumb item={similar} />
            <p className="min-w-48 flex-1 text-muted-foreground">
              Có sẵn “{similar.name}”: {similar.description}.{e.difference && ` Khác với nội dung: ${e.difference}`}
            </p>
          </div>
        )}
        <Select items={labels} value={choices[e.key]} disabled={busy}
          onValueChange={(v) => setChoices({ ...choices, [e.key]: v as string })}>
          <SelectTrigger className="w-full" aria-label={`Chọn hình cho ${e.name}`}>
            <SelectValue placeholder="Chọn: dùng lại hay tạo mới?" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(labels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
        {chosen && chosen.id !== similar?.id && <Thumb item={chosen} />}
        {choices[e.key] === NEW && !e.created && (
          <Textarea className="min-h-10 text-muted-foreground" aria-label={`Mô tả ${e.name}`} maxLength={600} disabled={busy}
            value={descriptions[e.key] ?? e.description} onChange={(ev) => setDescriptions({ ...descriptions, [e.key]: ev.target.value })} />
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Truyện cần những hình dưới đây. Chưa có gì được vẽ: bạn chọn rồi duyệt. Hình mới được lưu vào kho chung để dùng lại cho dự án sau.
      </p>
      {planNote && <Alert><AlertDescription>{planNote}</AlertDescription></Alert>}
      {GROUPS.map(({ type, label }) => {
        const list = elements.filter((e) => e.type === type)
        return list.length > 0 && (
          <div key={type} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">{label}</h3>
            {list.map(row)}
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || waiting.length > 0} onClick={() => onApprove(choices, descriptions)}>
          <Sparkles /> Duyệt và viết kịch bản
        </Button>
        <ClaudeTag />
        <span className="text-sm text-muted-foreground">
          {waiting.length > 0
            ? `Còn ${waiting.length} mục chưa chọn.`
            : `${drawing.length ? `Vẽ ${drawing.length} hình mới + ` : ''}viết kịch bản = ${drawing.length + 1} lượt Claude.`}
        </span>
      </div>
      <div className="flex flex-col gap-2 border-t pt-3">
        <Textarea className="min-h-10" value={note} maxLength={1000} disabled={busy} aria-label="Yêu cầu sửa danh sách"
          placeholder="Danh sách thiếu hoặc sai? Ví dụ: thêm con cáo, bỏ cái giỏ." onChange={(e) => setNote(e.target.value)} />
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={busy || !note.trim()} onClick={() => onRevise(note.trim())}>Sửa danh sách</Button>
          <ClaudeTag />
        </div>
      </div>
    </div>
  )
}
