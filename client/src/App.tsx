import { Captions, Clapperboard, Volume2 } from 'lucide-react'
import { useState } from 'react'
import Sidebar, { type MenuItem } from '@/components/Sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { config } from '@/config'
import { useTheme } from '@/hooks/useTheme'
import Subtitles from '@/pages/Subtitles'
import TextToSpeech from '@/pages/TextToSpeech'
import Video from '@/pages/Video'

const MENU: MenuItem[] = [
  { id: 'tts', label: 'Text to Speech', icon: Volume2 },
  { id: 'subtitle', label: 'Tạo phụ đề', icon: Captions },
  { id: 'video', label: 'Video', icon: Clapperboard },
]

const PAGES: Record<string, React.ReactNode> = {
  tts: <TextToSpeech />,
  subtitle: <Subtitles />,
  video: <Video />,
}

export default function App() {
  const { theme, toggle } = useTheme()
  const [active, setActive] = useState('tts')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar') === 'collapsed')

  function toggleCollapsed() {
    setCollapsed((c) => {
      localStorage.setItem('sidebar', c ? 'open' : 'collapsed')
      return !c
    })
  }

  return (
    <TooltipProvider>
      <div className="flex min-h-screen">
        <Sidebar items={MENU} active={active} onSelect={setActive}
                 collapsed={collapsed} onToggleCollapsed={toggleCollapsed} appName={config.appName}
                 theme={theme} onToggleTheme={toggle} />
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-6">
          {/* Các trang luôn được giữ trong DOM để không mất dữ liệu khi chuyển trang */}
          {Object.entries(PAGES).map(([id, page]) => (
            <div key={id} hidden={id !== active}>{page}</div>
          ))}
        </main>
      </div>
    </TooltipProvider>
  )
}
