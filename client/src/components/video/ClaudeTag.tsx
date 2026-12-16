import { Sparkles } from 'lucide-react'

/** Đánh dấu nút bên cạnh có gọi Claude. */
export function ClaudeTag() {
  return (
    <span className="inline-flex items-center gap-1 self-center text-xs whitespace-nowrap text-amber-600 dark:text-amber-400"
      title="Nút này gọi Claude: tính vào hạn mức gói Claude, hoặc tính phí theo token nếu server dùng API key">
      <Sparkles className="size-3" /> Tốn lượt Claude
    </span>
  )
}
