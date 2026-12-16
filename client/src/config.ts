/** Cấu hình đọc từ biến môi trường Vite (client/.env). Xem .env.example. */
const env = import.meta.env

function num(value: string | undefined, fallback: number): number {
  const n = Number(value)
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback
}

export const config = {
  apiUrl: (env.VITE_API_URL as string | undefined) || 'http://localhost:8000',
  appName: (env.VITE_APP_NAME as string | undefined) || 'Xưởng Phim',
  defaultEngine: (env.VITE_DEFAULT_ENGINE as string | undefined) || 'kokoro',
  defaultVoiceKokoro: (env.VITE_DEFAULT_VOICE_KOKORO as string | undefined) || 'af_heart',
  defaultSpeed: num(env.VITE_DEFAULT_SPEED, 1),
  maxChars: num(env.VITE_MAX_CHARS, 5000),
  subtitleLanguage: (env.VITE_SUBTITLE_DEFAULT_LANGUAGE as string | undefined) || 'auto',
  sampleText: {
    kokoro: (env.VITE_SAMPLE_TEXT_KOKORO as string | undefined) || 'Hello, this is a test of Kokoro text to speech.',
    vieneu: (env.VITE_SAMPLE_TEXT_VIENEU as string | undefined) || 'Xin chào, đây là bài thử nghiệm giọng đọc tiếng Việt.',
  } as Record<string, string>,
}
