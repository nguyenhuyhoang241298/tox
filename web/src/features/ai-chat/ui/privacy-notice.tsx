import { Info } from 'lucide-react'
import { Button } from '@/shared/ui'
import { AI_CHAT_COPY } from '../model/messages'

/** Thông báo dữ liệu lần đầu mở khung chat (không xin đồng ý, chỉ nhắc đừng gửi thông tin cá nhân). */
export function PrivacyNotice({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div
      role="note"
      className="bg-primary-soft text-foreground flex min-w-0 flex-col gap-2 rounded-md p-3"
    >
      <p className="text-label flex min-w-0 items-start gap-2 break-words">
        <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
        <span className="min-w-0">{AI_CHAT_COPY.privacyNotice}</span>
      </p>
      <Button
        type="button"
        variant="secondary"
        className="self-end"
        onClick={onDismiss}
      >
        {AI_CHAT_COPY.privacyAck}
      </Button>
    </div>
  )
}
