/**
 * Hỏi Claude qua Claude Code CLI (`claude -p`), dùng tài khoản đã đăng nhập, không cần API key.
 * Tắt hết công cụ và tuỳ biến: CLI chỉ trả về dữ liệu theo schema.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const HOW = 'Mở PowerShell, chạy "claude" rồi đăng nhập.'

const binary = () => {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN
  const local = join(homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude')
  return existsSync(local) ? local : 'claude'
}

/** Bỏ biến của phiên Claude Code đang chạy (nếu có) và API key, để dùng đúng gói đăng nhập. */
const cleanEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_EFFORT|ANTHROPIC_)/.test(k)),
  )

export function askClaudeCli(options: {
  model: string
  system: string
  content: unknown[]
  schema: unknown
  onText: (length: number) => void
}): Promise<unknown> {
  const child = spawn(
    binary(),
    [
      '-p',
      '--input-format', 'stream-json',
      '--output-format', 'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--model', options.model,
      '--effort', 'medium',
      '--system-prompt', options.system,
      '--json-schema', JSON.stringify(options.schema),
      '--tools', '',
      '--safe-mode',
      '--strict-mcp-config',
      '--no-session-persistence',
    ],
    { cwd: tmpdir(), env: cleanEnv(), windowsHide: true },
  )

  return new Promise((resolve, reject) => {
    let length = 0
    let stderr = ''
    let result: { is_error?: boolean; result?: string; structured_output?: unknown } | undefined
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error('Claude trả lời quá lâu (hơn 10 phút). Hãy thử lại.'))
    }, 10 * 60_000)

    child.on('error', () => reject(new Error('Không chạy được Claude Code CLI. Cài đặt nó hoặc đặt CLAUDE_BIN trong server/.env.')))
    child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-600)))
    createInterface({ input: child.stdout }).on('line', (line) => {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        return
      }
      if (event.type === 'result') result = event
      const delta = event.type === 'stream_event' ? event.event?.delta : undefined
      const chunk: string | undefined = delta?.partial_json ?? delta?.text
      if (chunk) options.onText((length += chunk.length))
    })
    child.on('close', () => {
      clearTimeout(timer)
      if (result && !result.is_error && result.structured_output) return resolve(result.structured_output)
      const detail = result?.result || stderr.trim() || 'không có phản hồi'
      reject(new Error(/log ?in|authentication|OAuth/i.test(detail) ? `Claude Code chưa đăng nhập. ${HOW}` : `Claude Code: ${detail.slice(0, 500)}`))
    })

    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify({ type: 'user', message: { role: 'user', content: options.content } }) + '\n')
  })
}
