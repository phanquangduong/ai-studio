/** Màu và phong cách riêng của dự án. */
import { Save, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { Theme, ThemeState } from '@/api/video'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const STYLES: Record<string, string> = {
  giay: 'Giấy cắt (gốc)', phang: 'Phẳng, không viền', muc: 'Viền mực đậm', ni: 'Vải nỉ, đường chỉ may', niphong: 'Nỉ phồng, viền đen nét nhỏ', pastel: 'Pastel nhạt',
}
const DEFAULT: Theme = { styles: { characters: 'giay', scenery: 'giay' }, colors: {} }

export function ThemePanel({ theme, busy, onSave }: { theme: ThemeState; busy: boolean; onSave: (theme: Theme) => void }) {
  const [draft, setDraft] = useState(theme.current)
  const [open, setOpen] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(theme.current)
  const customised = JSON.stringify(theme.current) !== JSON.stringify(DEFAULT)

  function setColor(group: string, from: string, to: string) {
    const colors = { ...draft.colors[group], [from]: to }
    if (from === to) delete colors[from]
    const all = { ...draft.colors, [group]: colors }
    if (!Object.keys(colors).length) delete all[group]
    setDraft({ ...draft, colors: all })
  }

  const style = (key: 'characters' | 'scenery', label: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <Select items={STYLES} value={draft.styles[key]} disabled={busy}
        onValueChange={(v) => setDraft({ ...draft, styles: { ...draft.styles, [key]: v as string } })}>
        <SelectTrigger className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(STYLES).map(([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )

  return (
    <details className="rounded-lg border p-3 text-sm" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">
        Bảng màu và phong cách của dự án{customised && ' · đã tuỳ chỉnh'}{dirty && ' · chưa lưu'}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-muted-foreground">
          Chỉ áp dụng cho dự án này, hình gốc dùng chung không đổi. Lưu xong phải duyệt lại ảnh bị ảnh hưởng.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {style('characters', 'Phong cách nhân vật')}
          {style('scenery', 'Phong cách bối cảnh, đạo cụ')}
        </div>
        {theme.groups.map((group) => (
          <div key={group.key} className="flex flex-col gap-1">
            <span>{group.label}</span>
            <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
              {[...new Set(group.colors.map((c) => c.use))].map((use) => (
                <div key={use} className="flex min-w-0 items-start gap-2 text-xs">
                  <span className="w-28 shrink-0 pt-1.5 text-muted-foreground">{use}</span>
                  <div className="flex min-w-0 flex-wrap gap-1">
                    {group.colors.filter((c) => c.use === use).map(({ hex: from, parts }) => {
                      const to = draft.colors[group.key]?.[from] ?? from
                      return (
                        <input key={from} type="color" value={to} disabled={busy} title={`Dùng ở: ${parts}`}
                          aria-label={`Màu ${use} của ${group.label}`}
                          className={`size-7 cursor-pointer rounded border-2 bg-transparent p-0 ${to === from ? 'border-border' : 'border-primary'}`}
                          onChange={(e) => setColor(group.key, from, e.target.value)} />
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-1">
          <Button size="sm" disabled={busy || !dirty} onClick={() => onSave(draft)}><Save /> Lưu và chụp lại ảnh</Button>
          {dirty && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(theme.current)}><Undo2 /> Bỏ thay đổi</Button>}
          {customised && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onSave(DEFAULT)}><Undo2 /> Trả về màu gốc</Button>
          )}
        </div>
      </div>
    </details>
  )
}
