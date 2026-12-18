import { Check } from 'lucide-react'
import { BoardIcon, ClapperIcon, IdeaIcon, LayersIcon, PictureIcon, PublishIcon, ScriptIcon, VoiceIcon } from '@/components/ColorIcons'

export const STEPS = [
  { label: 'Ý tưởng', icon: IdeaIcon },
  { label: 'Kịch bản', icon: ScriptIcon },
  { label: 'Storyboard', icon: BoardIcon },
  { label: 'Giọng đọc', icon: VoiceIcon },
  { label: 'Hình ảnh', icon: PictureIcon },
  { label: 'Dựng cảnh', icon: ClapperIcon },
  { label: 'Ráp & phụ đề', icon: LayersIcon },
  { label: 'Xuất bản', icon: PublishIcon },
]

/** Thanh tab 8 bước. `done[i]` = bước i đã xong. Chỉ bấm được tới bước đầu tiên chưa xong. */
export function Stepper({ done, current, active, onSelect }: {
  done: boolean[]
  current: number
  active: number
  onSelect: (step: number) => void
}) {
  return (
    <ol className="flex gap-2 overflow-x-auto rounded-2xl border bg-primary/15 p-2 shadow-md">
      {STEPS.map(({ label, icon: Icon }, i) => {
        const locked = i > current
        const finished = done[i] && !locked
        const selected = i === active
        return (
          <li key={label} className="min-w-[5.5rem] flex-1">
            <button
              type="button"
              disabled={locked}
              aria-current={selected ? 'step' : undefined}
              onClick={() => onSelect(i)}
              className={`relative flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-sm transition
                ${selected
                  ? 'bg-brand font-bold text-primary-foreground shadow-md ring-2 ring-primary/60'
                  : 'bg-card hover:bg-card hover:shadow disabled:opacity-50 disabled:hover:shadow-none'}`}
            >
              <Icon className="size-9 drop-shadow-sm" />
              <span className="whitespace-nowrap">{i + 1}. {label}</span>
              {finished && (
                <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="size-3" />
                </span>
              )}
              {i === current && !done[i] && !selected && <span className="absolute -top-1 right-1 size-2.5 rounded-full bg-primary ring-2 ring-card" />}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
