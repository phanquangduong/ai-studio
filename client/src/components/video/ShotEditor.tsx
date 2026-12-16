/** Sửa góc máy của một cảnh bằng tay. */
import { Plus, Save, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { SceneInfo, Shot } from '@/api/video'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const PRESETS: Record<string, string> = {
  staticWide: 'Toàn cảnh đứng yên', medium: 'Trung cảnh', closeUp: 'Cận cảnh', extremeCloseUp: 'Đặc tả',
  dollyIn: 'Đẩy máy vào', dollyOut: 'Kéo máy ra', panLeft: 'Lia trái', panRight: 'Lia phải', tiltUp: 'Ngước lên',
  tiltDown: 'Chúc xuống', tracking: 'Bám theo', parallax: 'Trượt nhiều lớp', focusTransition: 'Chuyển tiêu điểm', shake: 'Rung máy',
}
/** các kiểu máy không nhìn vào đối tượng nào */
const NO_TARGET = ['staticWide', 'parallax', 'shake']
const LEVELS: [number, string][] = [[0, 'Không'], [0.3, 'Nhẹ'], [0.5, 'Vừa'], [1, 'Mạnh'], [1.5, 'Rất mạnh']]

const momentKey = (at: Shot['at']) => (at.line < 0 ? 'scene' : `${at.line}:${at.edge}`)

function Field({ label, value, items, disabled, onChange }: {
  label: string
  value: string
  items: [string, string][]
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-muted-foreground">{label}</span>
      <Select items={Object.fromEntries(items)} value={value} disabled={disabled} onValueChange={(v) => onChange(v as string)}>
        <SelectTrigger className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          {items.map(([id, text]) => <SelectItem key={id || 'none'} value={id}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
  )
}

export function ShotEditor({ scene, busy, onSave }: { scene: SceneInfo; busy: boolean; onSave: (shots: Shot[]) => void }) {
  const saved = scene.shots!
  const [shots, setShots] = useState(saved)
  const [open, setOpen] = useState(false)
  const dirty = JSON.stringify(shots) !== JSON.stringify(saved)
  const change = (index: number, patch: Partial<Shot>) => setShots(shots.map((s, i) => (i === index ? { ...s, ...patch } : s)))

  const moments: [string, string][] = [
    ['scene', 'Đầu cảnh'],
    ...(scene.lines ?? []).flatMap((line, i): [string, string][] => {
      const short = line.text.length > 30 ? `${line.text.slice(0, 30)}…` : line.text
      return [
        [`${i}:start`, `Khi nói câu ${i + 1}: ${line.speaker} - ${short}`],
        [`${i}:end`, `Hết câu ${i + 1}: ${line.speaker} - ${short}`],
      ]
    }),
  ]

  function add() {
    const used = new Set(shots.map((s) => momentKey(s.at)))
    const [free] = moments.find(([key]) => !used.has(key)) ?? []
    // hết mốc trống thì đặt sau góc cuối 1 giây
    const last = shots[shots.length - 1].at
    const at: Shot['at'] = !free
      ? { ...last, offset: last.offset + 1 }
      : free === 'scene'
        ? { line: -1, edge: 'start', offset: 0 }
        : { line: Number(free.split(':')[0]), edge: free.split(':')[1] as 'start' | 'end', offset: 0 }
    setShots([...shots, { preset: 'medium', at, intensity: 0.5, target: scene.targets?.[0]?.id ?? '' }])
  }

  return (
    <details className="text-xs" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-medium">
        Góc máy ({shots.length}){dirty && ' · chưa lưu'}
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {shots.map((shot, i) => {
          const targets: [string, string][] = [['', 'Toàn cảnh'], ...(scene.targets ?? []).map((t): [string, string] => [t.id, t.label])]
          if (!targets.some(([id]) => id === shot.target)) targets.push([shot.target, `Điểm đặt sẵn (${shot.target})`])
          const levels = LEVELS.map(([n, text]): [string, string] => [String(n), text])
          if (!LEVELS.some(([n]) => n === shot.intensity)) levels.push([String(shot.intensity), `Mức ${shot.intensity}`])
          const offset = shot.at.offset ? ` (${shot.at.offset > 0 ? '+' : ''}${shot.at.offset} giây)` : ''
          return (
            <div key={i} className="flex flex-col gap-2 rounded-lg border p-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">Góc {i + 1}</span>
                <Button size="icon-sm" variant="ghost" aria-label={`Xoá góc ${i + 1}`} disabled={busy || shots.length < 2}
                  onClick={() => setShots(shots.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Kiểu máy" value={shot.preset} items={Object.entries(PRESETS)} disabled={busy}
                  onChange={(preset) => change(i, { preset })} />
                <Field label={`Bắt đầu từ${offset}`} value={momentKey(shot.at)} items={moments} disabled={busy}
                  onChange={(key) => change(i, {
                    at: key === 'scene'
                      ? { line: -1, edge: 'start', offset: 0 }
                      : { line: Number(key.split(':')[0]), edge: key.split(':')[1] as 'start' | 'end', offset: 0 },
                  })} />
                <Field label="Nhìn vào" value={shot.target} items={targets} disabled={busy || NO_TARGET.includes(shot.preset)}
                  onChange={(target) => change(i, { target })} />
                <Field label="Độ mạnh chuyển động" value={String(shot.intensity)} items={levels} disabled={busy || shot.preset === 'staticWide'}
                  onChange={(v) => change(i, { intensity: Number(v) })} />
              </div>
            </div>
          )
        })}
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" disabled={busy} onClick={add}><Plus /> Thêm góc</Button>
          <Button size="sm" disabled={busy || !dirty} onClick={() => onSave(shots)}><Save /> Lưu góc máy</Button>
          {dirty && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setShots(saved)}><Undo2 /> Bỏ thay đổi</Button>}
        </div>
      </div>
    </details>
  )
}
