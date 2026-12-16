import type { LucideIcon } from 'lucide-react'
import { Moon, PanelLeftClose, PanelLeftOpen, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { Theme } from '@/hooks/useTheme'

export interface MenuItem {
  id: string
  label: string
  icon: LucideIcon
}

interface Props {
  items: MenuItem[]
  active: string
  onSelect: (id: string) => void
  collapsed: boolean
  onToggleCollapsed: () => void
  theme: Theme
  onToggleTheme: () => void
  appName: string
}

interface NavButtonProps {
  label: string
  icon: LucideIcon
  collapsed: boolean
  active?: boolean
  onClick: () => void
}

/** Nút menu: khi thu gọn chỉ hiện icon và có tooltip ghi tên. */
function NavButton({ label, icon: Icon, collapsed, active, onClick }: NavButtonProps) {
  const button = (
    <Button
      variant="ghost"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'h-10 w-full justify-start gap-3 px-3 text-sm',
        active && 'bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 hover:text-sidebar-primary-foreground dark:hover:bg-sidebar-primary/90',
      )}
    >
      <Icon className="size-5" />
      {!collapsed && <span className="truncate">{label}</span>}
    </Button>
  )
  if (!collapsed) return button
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

export default function Sidebar({
  items, active, onSelect, collapsed, onToggleCollapsed, theme, onToggleTheme, appName,
}: Props) {
  return (
    <aside
      className={cn(
        'sticky top-0 flex h-screen shrink-0 flex-col gap-2 border-r border-sidebar-border bg-sidebar p-2 text-sidebar-foreground transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-60',
        !collapsed && 'max-sm:fixed max-sm:z-20 max-sm:shadow-xl',
      )}
    >
      <div className="flex h-10 items-center gap-2">
        <Button
          variant="ghost"
          size="icon-lg"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          title={collapsed ? 'Mở rộng' : 'Thu gọn'}
        >
          {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        </Button>
        {!collapsed && <span className="truncate font-semibold">{appName}</span>}
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {items.map((it) => (
          <NavButton key={it.id} label={it.label} icon={it.icon} collapsed={collapsed}
                     active={it.id === active} onClick={() => onSelect(it.id)} />
        ))}
      </nav>

      <NavButton
        label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
        icon={theme === 'dark' ? Sun : Moon}
        collapsed={collapsed}
        onClick={onToggleTheme}
      />
    </aside>
  )
}
