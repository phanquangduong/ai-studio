import { RotateCcw } from 'lucide-react'
import { PaletteIcon } from '@/components/ColorIcons'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { brandCss, DEFAULT_BRAND, type Brand } from '@/hooks/useBrand'

const SOLIDS = ['#7c3aed', '#2563eb', '#0891b2', '#059669', '#65a30d', '#d97706', '#ea580c', '#dc2626', '#db2777', '#475569']
const GRADIENTS: [string, string][] = [
  ['#7c3aed', '#f97316'], ['#2563eb', '#06b6d4'], ['#059669', '#a3e635'], ['#ec4899', '#f59e0b'],
  ['#6366f1', '#ec4899'], ['#0ea5e9', '#8b5cf6'], ['#ef4444', '#f59e0b'], ['#14b8a6', '#3b82f6'],
]

const same = (a: Brand, b: Brand) => a.mode === b.mode && a.from === b.from && (a.mode === 'solid' || a.to === b.to)

/** Nút chọn màu chủ đạo (shadcn Popover): bảng màu đơn hoặc gradient, kèm ô chọn màu tuỳ ý. */
export function BrandPicker({ brand, onChange }: { brand: Brand; onChange: (b: Brand) => void }) {
  const swatch = (b: Brand, label: string) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      aria-pressed={same(brand, b)}
      title={label}
      onClick={() => onChange(b)}
      style={{ backgroundImage: brandCss(b) }}
      className={`size-8 rounded-lg border shadow-sm transition hover:scale-110 ${same(brand, b) ? 'ring-2 ring-foreground ring-offset-2 ring-offset-popover' : ''}`}
    />
  )
  const tab = (mode: Brand['mode'], text: string) => (
    <button
      type="button"
      aria-pressed={brand.mode === mode}
      onClick={() => onChange({ ...brand, mode })}
      className={`flex-1 rounded-lg px-3 py-1 text-sm ${brand.mode === mode ? 'bg-brand font-semibold text-primary-foreground' : 'hover:bg-muted'}`}
    >
      {text}
    </button>
  )
  const picker = (label: string, value: string, onPick: (v: string) => void) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="color" value={value} aria-label={label} onChange={(e) => onPick(e.target.value)}
        className="size-8 cursor-pointer rounded border bg-transparent p-0" />
      {label}
    </label>
  )

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" size="icon-lg" className="rounded-xl shadow-sm" aria-label="Màu chủ đạo" title="Màu chủ đạo" />}
      >
        <PaletteIcon className="size-6" />
      </PopoverTrigger>
      <PopoverContent aria-label="Chọn màu chủ đạo" className="flex flex-col gap-3">
        <div className="flex gap-1 rounded-xl border bg-muted/50 p-1">{tab('solid', 'Đơn sắc')}{tab('gradient', 'Gradient')}</div>

        <div className="flex flex-wrap gap-2">
          {brand.mode === 'solid'
            ? SOLIDS.map((c) => swatch({ mode: 'solid', from: c, to: c }, c))
            : GRADIENTS.map(([a, b]) => swatch({ mode: 'gradient', from: a, to: b }, `${a} → ${b}`))}
        </div>

        <div className="flex flex-col gap-2 border-t pt-3">
          {picker(brand.mode === 'solid' ? 'Màu' : 'Màu đầu', brand.from, (v) => onChange({ ...brand, from: v, ...(brand.mode === 'solid' && { to: v }) }))}
          {brand.mode === 'gradient' && picker('Màu cuối', brand.to, (v) => onChange({ ...brand, to: v }))}
        </div>

        <div className="h-8 rounded-lg shadow-inner" style={{ backgroundImage: brandCss(brand) }} aria-hidden />
        <Button variant="ghost" size="sm" disabled={same(brand, DEFAULT_BRAND)} onClick={() => onChange(DEFAULT_BRAND)}>
          <RotateCcw /> Về mặc định
        </Button>
      </PopoverContent>
    </Popover>
  )
}
