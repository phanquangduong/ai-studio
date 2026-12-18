import { useState } from 'react'
import { CaptionIcon, ClapperIcon, LogoIcon, MoonIcon, SpeakerIcon, SunIcon } from '@/components/ColorIcons'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { config } from '@/config'
import { BrandPicker } from '@/components/BrandPicker'
import { useBrand } from '@/hooks/useBrand'
import { useTheme } from '@/hooks/useTheme'
import Subtitles from '@/pages/Subtitles'
import TextToSpeech from '@/pages/TextToSpeech'
import Video from '@/pages/Video'

const MENU = [
  { id: 'video', label: 'Video', icon: ClapperIcon },
  { id: 'tts', label: 'Text to Speech', icon: SpeakerIcon },
  { id: 'subtitle', label: 'Tạo phụ đề', icon: CaptionIcon },
]

const PAGES: Record<string, React.ReactNode> = {
  video: <Video />,
  tts: <TextToSpeech />,
  subtitle: <Subtitles />,
}

export default function App() {
  const { theme, toggle } = useTheme()
  const { brand, setBrand } = useBrand()
  const [active, setActive] = useState('video')

  return (
    <TooltipProvider>
      <div className="min-h-screen">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-card/90 px-4 py-4 shadow-sm backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex shrink-0 items-center gap-2.5">
              <LogoIcon className="size-9" />
              <span className="text-lg font-extrabold tracking-tight max-sm:hidden">{config.appName}</span>
            </div>
            <nav className="flex gap-1.5 overflow-x-auto">
              {MENU.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-current={id === active ? 'page' : undefined}
                  onClick={() => setActive(id)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition
                    ${id === active
                      ? 'border-transparent bg-brand font-bold text-primary-foreground shadow-md'
                      : 'bg-card hover:shadow'}`}
                >
                  <Icon className="size-6" />
                  {label}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
          <BrandPicker brand={brand} onChange={setBrand} />
          <Button
            variant="outline"
            size="icon-lg"
            className="rounded-xl shadow-sm"
            onClick={toggle}
            aria-label={theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          >
            {theme === 'dark' ? <SunIcon className="size-6" /> : <MoonIcon className="size-6" />}
          </Button>
          </div>
        </header>
        <main className="w-full px-4 py-4 sm:px-6">
          {/* Các trang luôn được giữ trong DOM để không mất dữ liệu khi chuyển trang */}
          {Object.entries(PAGES).map(([id, page]) => (
            <div key={id} hidden={id !== active}>{id === 'video' ? page : <div className="mx-auto max-w-3xl">{page}</div>}</div>
          ))}
        </main>
      </div>
    </TooltipProvider>
  )
}
