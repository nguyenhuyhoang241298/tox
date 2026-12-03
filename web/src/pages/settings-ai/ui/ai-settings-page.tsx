import { AiChatToggleCard } from '@/features/ai-chat'

/** Cài đặt › Trợ lý AI. Mỗi khối là một card của feature; khối mới thêm vào danh sách bên dưới. */
export function AiSettingsPage() {
  return (
    <section aria-labelledby="ai-heading" className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 id="ai-heading" className="text-h2">
          Trợ lý AI
        </h2>
        <p className="text-body text-muted-foreground">
          Bong bóng chat với trợ lý học tiếng Anh.
        </p>
      </header>
      <div className="flex flex-col gap-6">
        <AiChatToggleCard />
      </div>
    </section>
  )
}
