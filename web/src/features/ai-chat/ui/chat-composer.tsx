import { SendHorizontal, Square } from 'lucide-react'
import { type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/shared/ui'
import { AI_CHAT_COPY, AI_CHAT_MAX_USER_CHARS } from '../model/messages'

const COUNTER_FROM = 1800

/** Ô nhập: Enter gửi, Shift+Enter xuống dòng, tự giãn tối đa ~5 dòng; khi đang trả lời nút Gửi thành "Dừng". */
export function ChatComposer({
  isPending,
  onSend,
  onStop,
}: {
  isPending: boolean
  onSend: (text: string) => void
  onStop: () => void
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text])

  function submit() {
    if (isPending || text.trim() === '') return
    onSend(text)
    setText('')
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: Enter chốt chữ khi gõ tiếng Việt (Telex/VNI) không được tính là gửi.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    submit()
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className="flex min-w-0 items-end gap-2">
        <textarea
          ref={ref}
          autoFocus
          rows={1}
          value={text}
          maxLength={AI_CHAT_MAX_USER_CHARS}
          placeholder={AI_CHAT_COPY.placeholder}
          aria-label={AI_CHAT_COPY.placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          className="border-input bg-card text-foreground text-body placeholder:text-muted-foreground max-h-[8.5rem] min-h-11 min-w-0 flex-1 resize-none rounded-md border px-3 py-2"
        />
        {isPending ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={onStop}
          >
            <Square aria-hidden className="size-4" />
            <span className="sr-only">{AI_CHAT_COPY.stop}</span>
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={text.trim() === ''}>
            <SendHorizontal aria-hidden />
            <span className="sr-only">{AI_CHAT_COPY.send}</span>
          </Button>
        )}
      </div>
      {text.length >= COUNTER_FROM && (
        <p className="text-caption text-muted-foreground self-end tabular-nums">
          {text.length}/{AI_CHAT_MAX_USER_CHARS}
        </p>
      )}
    </form>
  )
}
