import type Anthropic from '@anthropic-ai/sdk'
import { AI_CHAT_MAX_ASSISTANT_CHARS } from './messages'

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  status: 'done' | 'streaming' | 'stopped' | 'truncated' | 'refused' | 'error'
  error?: string
}

const KEPT_STATUSES: ChatMessage['status'][] = ['done', 'stopped', 'truncated']
const MAX_HISTORY = 20

export function toApiHistory(
  messages: ChatMessage[],
  pendingUserText: string,
): Anthropic.MessageParam[] {
  const history: Anthropic.MessageParam[] = []
  for (let i = 0; i + 1 < messages.length; i += 2) {
    const user = messages[i]
    const assistant = messages[i + 1]
    if (
      user &&
      assistant &&
      user.role === 'user' &&
      assistant.role === 'assistant' &&
      KEPT_STATUSES.includes(assistant.status) &&
      assistant.content.trim() !== ''
    ) {
      history.push(
        { role: 'user', content: user.content },
        {
          role: 'assistant',
          content: assistant.content.slice(0, AI_CHAT_MAX_ASSISTANT_CHARS),
        },
      )
    }
  }
  history.push({ role: 'user', content: pendingUserText })
  const tail = history.slice(-MAX_HISTORY)
  return tail[0]?.role === 'assistant' ? tail.slice(1) : tail
}
