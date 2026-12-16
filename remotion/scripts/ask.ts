/**
 * Hỏi Claude và nhận về JSON theo schema.
 * Mặc định qua Claude Code CLI (tính vào hạn mức gói); có ANTHROPIC_API_KEY thì gọi API (tính phí theo lượt).
 */
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import { askClaudeCli } from './claude-cli'

type Request = {
  model: string
  system: string
  content: Anthropic.Beta.BetaContentBlockParam[]
  schema: z.ZodObject
  /** gọi khi có thêm chữ, với tổng số ký tự đã nhận */
  onText: (length: number) => void
}

function explain(error: unknown): string {
  const how = 'Thêm ANTHROPIC_API_KEY vào server/.env rồi khởi động lại server.'
  if (error instanceof Anthropic.AuthenticationError) return `API key không hợp lệ. ${how}`
  if (error instanceof Anthropic.RateLimitError) return 'Đang bị giới hạn lượt gọi, hãy thử lại sau ít phút.'
  if (error instanceof Anthropic.APIConnectionError) return 'Không kết nối được tới Claude API. Kiểm tra mạng.'
  if (error instanceof Anthropic.APIError) return `Claude API lỗi ${error.status}: ${error.message}`
  const message = (error as Error).message
  return /authentication|apiKey/i.test(message) ? `Chưa có API key. ${how}` : message
}

async function viaApi({ model, system, content, schema, onText }: Request) {
  const stream = new Anthropic().beta.messages.stream({
    model,
    max_tokens: 64000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'medium', format: zodOutputFormat(schema) },
  })
  let length = 0
  stream.on('text', (delta) => onText((length += delta.length)))
  const response = await stream.finalMessage().catch((e) => {
    throw new Error(explain(e))
  })
  if (response.stop_reason === 'refusal') throw new Error('Claude từ chối yêu cầu này. Hãy diễn đạt lại.')
  if (response.stop_reason === 'max_tokens') throw new Error('Câu trả lời quá dài nên bị cắt. Hãy yêu cầu đơn giản hơn.')
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  const { input_tokens, output_tokens } = response.usage
  // giá claude-opus-5-5: $4 / $20 mỗi triệu token
  const cost = (input_tokens * 4 + output_tokens * 20) / 1e6
  return { raw: JSON.parse(text) as unknown, note: ` (khoảng $${cost.toFixed(2)})` }
}

export async function ask(request: Request): Promise<{ raw: unknown; note: string }> {
  if (process.env.ANTHROPIC_API_KEY) return viaApi(request)
  const schema = zodOutputFormat(request.schema).schema
  return { raw: await askClaudeCli({ ...request, schema }), note: '' }
}
