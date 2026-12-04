import type { ComponentProps } from 'react'
import Markdown, { type Components } from 'react-markdown'
import { Button } from '@/shared/ui'
import type { ChatMessage as Message } from '../model/conversation'
import { AI_CHAT_COPY } from '../model/messages'

const BUBBLE = 'min-w-0 max-w-[85%] rounded-lg px-3 py-2 break-words'

const MARKDOWN_COMPONENTS: Components = {
  a: ({ node: _node, ...props }: ComponentProps<'a'> & { node?: unknown }) => (
    <a
      {...props}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary break-all underline underline-offset-2"
    />
  ),
  p: ({ node: _node, ...props }) => (
    <p {...props} className="my-2 first:mt-0 last:mb-0" />
  ),
  ul: ({ node: _node, ...props }) => (
    <ul {...props} className="my-2 list-disc pl-5" />
  ),
  ol: ({ node: _node, ...props }) => (
    <ol {...props} className="my-2 list-decimal pl-5" />
  ),
  pre: ({ node: _node, ...props }) => (
    <pre
      {...props}
      className="bg-card text-label my-2 max-w-full overflow-x-auto rounded-md p-2"
    />
  ),
  code: ({ node: _node, ...props }) => (
    <code {...props} className="text-label font-mono break-words" />
  ),
}

/** Một tin trong hội thoại. `canRetry`: tin AI cuối cùng bị lỗi thì hiện "Thử lại". */
export function ChatMessage({
  message,
  canRetry,
  onRetry,
}: {
  message: Message
  canRetry: boolean
  onRetry: () => void
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <p
          className={`${BUBBLE} bg-primary text-primary-foreground text-body whitespace-pre-wrap`}
        >
          {message.content}
        </p>
      </div>
    )
  }
  const waiting = message.status === 'streaming' && message.content === ''
  return (
    <div className="flex justify-start">
      <div className={`${BUBBLE} bg-muted text-foreground text-body`}>
        {waiting ? (
          <span className="text-muted-foreground animate-pulse" aria-hidden>
            …
          </span>
        ) : (
          message.content !== '' && (
            <Markdown
              components={MARKDOWN_COMPONENTS}
              disallowedElements={['img']}
              unwrapDisallowed
            >
              {message.content}
            </Markdown>
          )
        )}
        {message.status === 'stopped' && <Note>{AI_CHAT_COPY.stopped}</Note>}
        {message.status === 'truncated' && (
          <Note>{AI_CHAT_COPY.truncated}</Note>
        )}
        {message.status === 'error' && (
          <div className="mt-2 flex flex-col items-start gap-2">
            <p className="text-danger text-label">
              {message.error ?? AI_CHAT_COPY.errors.generic}
            </p>
            {canRetry && (
              <Button type="button" variant="secondary" onClick={onRetry}>
                {AI_CHAT_COPY.retry}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Note({ children }: { children: string }) {
  return <p className="text-muted-foreground text-label mt-2">{children}</p>
}
