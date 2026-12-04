import { Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useIsMobile } from '@/shared/lib'
import {
  Button,
  Sheet,
  SheetContent,
  SheetTitle,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/shared/ui'
import { AI_CHAT_COPY } from '../model/messages'
import { useAiChat } from '../model/use-ai-chat'
import { AiChatPanel } from './ai-chat-panel'

/**
 * Bong bóng + khung chat với trợ lý AI, neo góc dưới phải. Trạng thái mở và hội thoại (`useAiChat`) nằm ở đây
 * nên đóng/mở khung không làm mất hội thoại. Desktop: thẻ nổi không chặn trang; mobile: Sheet toàn màn hình.
 * Khi khung mở bong bóng ẩn (khung đã có nút Đóng và che đúng chỗ đó); đóng thì focus về bong bóng.
 */
export function AiChatWidget() {
  const chat = useAiChat()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const bubbleRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (wasOpen.current && !open) bubbleRef.current?.focus()
    wasOpen.current = open
  }, [open])

  const close = () => setOpen(false)

  return (
    <TooltipProvider>
      {!open && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={bubbleRef}
              type="button"
              size="icon"
              aria-label={AI_CHAT_COPY.openLabel}
              onClick={() => setOpen(true)}
              className="shadow-popover fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 size-14 rounded-full md:right-6 md:bottom-6"
            >
              <Sparkles aria-hidden strokeWidth={1.75} className="size-6" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">{AI_CHAT_COPY.tooltip}</TooltipContent>
        </Tooltip>
      )}
      {isMobile ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            aria-describedby={undefined}
            className="h-dvh gap-0 rounded-none p-0"
          >
            <AiChatPanel chat={chat} onClose={close} Title={SheetTitle} />
          </SheetContent>
        </Sheet>
      ) : (
        open && (
          <section
            role="dialog"
            aria-label={AI_CHAT_COPY.title}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close()
            }}
            className="border-border bg-card shadow-popover fixed right-6 bottom-6 z-40 flex h-[min(35rem,calc(100dvh-3rem))] w-[min(23.75rem,calc(100vw-3rem))] flex-col overflow-hidden rounded-lg border"
          >
            <AiChatPanel chat={chat} onClose={close} />
          </section>
        )
      )}
    </TooltipProvider>
  )
}
