import { RotateCcw, Sparkles, X } from 'lucide-react'
import { type ElementType, useEffect, useRef, useState } from 'react'
import { Button } from '@/shared/ui'
import {
  dismissPrivacyNotice,
  isPrivacyNoticeDismissed,
} from '../model/notice-storage'
import { AI_CHAT_COPY } from '../model/messages'
import type { useAiChat } from '../model/use-ai-chat'
import { ChatComposer } from './chat-composer'
import type { ChatMessage as ChatMessageModel } from '../model/conversation'
import { ChatMessage } from './chat-message'
import { PrivacyNotice } from './privacy-notice'

const STICK_THRESHOLD_PX = 48

/**
 * Nội dung khung chat (dùng chung cho thẻ nổi desktop và Sheet mobile). `Title` là thẻ tiêu đề: mobile truyền
 * `SheetTitle` để Dialog có tên.
 */
export function AiChatPanel({
  chat,
  onClose,
  Title = 'h2',
}: {
  chat: ReturnType<typeof useAiChat>
  onClose: () => void
  Title?: ElementType
}) {
  const { messages, isPending, send, retry, stop, reset } = chat
  const [showNotice, setShowNotice] = useState(
    () => !isPrivacyNoticeDismissed(),
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)

  // Tự cuộn xuống cuối khi có chữ mới, trừ khi người dùng đang cuộn lên đọc.
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [messages])

  function onScroll() {
    const el = scrollRef.current
    if (!el) return
    stickRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD_PX
  }

  const last = messages.at(-1)
  // Trình đọc màn hình chỉ nghe tin AI khi nó hoàn tất (không đọc từng token): vùng sr-only này rỗng lúc đang stream.
  const announcement =
    last?.role === 'assistant' && last.status !== 'streaming'
      ? [last.content, announcementNote(last)].filter(Boolean).join(' ')
      : ''

  return (
    <>
      <header className="border-border flex shrink-0 items-center gap-2 border-b px-4 py-2">
        <Sparkles className="text-primary size-5 shrink-0" aria-hidden />
        <Title className="text-h3 min-w-0 flex-1 truncate">
          {AI_CHAT_COPY.title}
        </Title>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={AI_CHAT_COPY.newChat}
          title={AI_CHAT_COPY.newChat}
          onClick={reset}
        >
          <RotateCcw aria-hidden strokeWidth={1.75} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={AI_CHAT_COPY.close}
          title={AI_CHAT_COPY.close}
          onClick={onClose}
        >
          <X aria-hidden strokeWidth={1.75} />
        </Button>
      </header>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto p-4"
      >
        {showNotice && (
          <PrivacyNotice
            onDismiss={() => {
              dismissPrivacyNotice()
              setShowNotice(false)
            }}
          />
        )}
        <div className="flex justify-start">
          <p className="bg-muted text-foreground text-body max-w-[85%] min-w-0 rounded-lg px-3 py-2 break-words">
            {AI_CHAT_COPY.greeting}
          </p>
        </div>
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {AI_CHAT_COPY.suggestions.map((s) => (
              <Button
                key={s}
                type="button"
                variant="secondary"
                className="h-auto min-h-11 max-w-full py-2 whitespace-normal"
                onClick={() => send(s)}
              >
                {s}
              </Button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <ChatMessage
            key={m.id}
            message={m}
            canRetry={m === last && !isPending}
            onRetry={retry}
          />
        ))}
      </div>
      <div
        aria-live="polite"
        data-testid="ai-chat-announcer"
        className="sr-only"
      >
        {announcement}
      </div>
      <div className="border-border flex shrink-0 flex-col gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <ChatComposer isPending={isPending} onSend={send} onStop={stop} />
        <p className="text-caption text-muted-foreground">
          {AI_CHAT_COPY.footer}
        </p>
      </div>
    </>
  )
}

function announcementNote(m: ChatMessageModel): string {
  if (m.status === 'stopped') return AI_CHAT_COPY.stopped
  if (m.status === 'truncated') return AI_CHAT_COPY.truncated
  if (m.status === 'error') return m.error ?? AI_CHAT_COPY.errors.generic
  return ''
}
