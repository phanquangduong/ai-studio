import { Check, Clapperboard, FileText, Film, Image, Layers, Lightbulb, Package, Volume2 } from 'lucide-react'

export const STEPS = [
  { label: 'Ý tưởng', icon: Lightbulb },
  { label: 'Kịch bản', icon: FileText },
  { label: 'Storyboard', icon: Film },
  { label: 'Âm thanh', icon: Volume2 },
  { label: 'Hình ảnh', icon: Image },
  { label: 'Dựng cảnh', icon: Clapperboard },
  { label: 'Ráp, hậu kỳ', icon: Layers },
  { label: 'Xuất bản', icon: Package },
]

/** `done[i]` = bước i đã xong. Chỉ bấm được tới bước đầu tiên chưa xong. */
export function Stepper({ done, current, active, onSelect }: {
  done: boolean[]
  current: number
  active: number
  onSelect: (step: number) => void
}) {
  return (
    <ol className="mt-3 flex overflow-x-auto py-1">
      {STEPS.map(({ label, icon: Icon }, i) => {
        const locked = i > current
        const finished = done[i] && !locked
        return (
          <li key={label} className="relative flex min-w-20 flex-1 flex-col items-center">
            {i > 0 && <span className={`absolute top-4 right-1/2 h-px w-full ${locked ? 'bg-border' : 'bg-primary'}`} />}
            <button
              type="button"
              disabled={locked}
              aria-current={i === active ? 'step' : undefined}
              onClick={() => onSelect(i)}
              className="group relative z-10 flex flex-col items-center gap-1.5"
            >
              <span className={`flex size-8 items-center justify-center rounded-full border text-sm font-medium
                ${finished ? 'border-primary bg-primary text-primary-foreground' : 'bg-card group-disabled:text-muted-foreground'}
                ${i === active ? 'ring-3 ring-ring/50' : ''}`}>
                {finished ? <Check className="size-4" /> : i + 1}
              </span>
              <Icon className="size-4 text-muted-foreground group-disabled:opacity-45" />
              <span className={`text-center text-xs group-disabled:opacity-45 ${i === active ? 'font-semibold' : ''}`}>{label}</span>
              {i === current && !done[i] && <span className="rounded-full border px-2 text-[10px] whitespace-nowrap">Bạn đang ở đây</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
