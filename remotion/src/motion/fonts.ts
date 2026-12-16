import '@fontsource/patrick-hand/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/800.css'
import { useEffect, useState } from 'react'
import { cancelRender, useDelayRender } from 'remotion'

/** Chờ font (có dấu tiếng Việt) trước khi chụp frame. */
export function useFonts() {
  const { delayRender, continueRender } = useDelayRender()
  const [handle] = useState(() => delayRender('Đang tải font'))
  useEffect(() => {
    const sample = 'Tiếng Việt: ảữợ ABC'
    Promise.all(
      ["400 40px 'Patrick Hand'", "500 40px 'Be Vietnam Pro'", "800 40px 'Be Vietnam Pro'"].map((f) => document.fonts.load(f, sample)),
    ).then(() => continueRender(handle), cancelRender)
  }, [handle, continueRender])
}
