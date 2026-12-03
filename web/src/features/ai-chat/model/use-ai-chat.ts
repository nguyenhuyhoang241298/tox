import Anthropic from '@anthropic-ai/sdk'
import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useReducer, useRef } from 'react'
import { AI_CHAT_PLACEHOLDER_MODEL, anthropicClient } from '@/shared/api'
import { useInFlightGuard } from '@/shared/lib'
import { toApiHistory, type ChatMessage } from './conversation'
import { AI_CHAT_COPY, toAiChatErrorMessage } from './messages'

type Action =
  | { type: 'start'; user: ChatMessage; assistant: ChatMessage }
  | { type: 'append'; id: string; delta: string }
  | { type: 'finish'; id: string; patch: Partial<ChatMessage> }
  | { type: 'truncateTo'; length: number }
  | { type: 'reset' }

function reducer(state: ChatMessage[], action: Action): ChatMessage[] {
  switch (action.type) {
    case 'start':
      return [...state, action.user, action.assistant]
    case 'append':
      return state.map((m) =>
        m.id === action.id ? { ...m, content: m.content + action.delta } : m,
      )
    case 'finish':
      return state.map((m) =>
        m.id === action.id ? { ...m, ...action.patch } : m,
      )
    case 'truncateTo':
      return state.slice(0, action.length)
    case 'reset':
      return []
  }
}

type SendVariables = { history: Anthropic.MessageParam[]; assistantId: string }

export function useAiChat() {
  const [messages, dispatch] = useReducer(reducer, [])
  const controllerRef = useRef<AbortController | null>(null)
  // Phiên hiện hành: reset() tăng số này để bỏ qua kết quả của stream cũ.
  const generationRef = useRef(0)
  const guard = useInFlightGuard()

  // Rời khỏi chat (vd. đăng xuất làm AppShell unmount): hủy stream đang chạy.
  useEffect(
    () => () => {
      generationRef.current += 1
      controllerRef.current?.abort()
    },
    [],
  )

  const { mutateAsync, isPending } = useMutation({
    mutationFn: async ({ history, assistantId }: SendVariables) => {
      const generation = generationRef.current
      const controller = new AbortController()
      controllerRef.current = controller
      const live = () => generation === generationRef.current
      try {
        const stream = anthropicClient.messages
          .stream(
            {
              model: AI_CHAT_PLACEHOLDER_MODEL,
              max_tokens: 1,
              messages: history,
            },
            { signal: controller.signal },
          )
          .on('text', (delta) => {
            if (live()) dispatch({ type: 'append', id: assistantId, delta })
          })
        const final = await stream.finalMessage()
        if (!live()) return
        if (final.stop_reason === 'refusal') {
          dispatch({
            type: 'finish',
            id: assistantId,
            patch: { status: 'refused', content: AI_CHAT_COPY.refused },
          })
        } else {
          dispatch({
            type: 'finish',
            id: assistantId,
            patch: {
              status: final.stop_reason === 'max_tokens' ? 'truncated' : 'done',
            },
          })
        }
      } catch (error) {
        if (!live()) return
        if (error instanceof Anthropic.APIUserAbortError) {
          dispatch({
            type: 'finish',
            id: assistantId,
            patch: { status: 'stopped' },
          })
        } else {
          dispatch({
            type: 'finish',
            id: assistantId,
            patch: { status: 'error', error: toAiChatErrorMessage(error) },
          })
        }
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null
      }
    },
  })

  const submit = useCallback(
    (text: string, base: ChatMessage[], isRetry = false) => {
      const user: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text,
        status: 'done',
      }
      const assistant: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        status: 'streaming',
      }
      // Key theo phiên: reset() đổi key nên lượt gửi mới không bị chặn bởi stream cũ đang hủy.
      void guard(`ai-chat-${generationRef.current}`, () => {
        if (isRetry) dispatch({ type: 'truncateTo', length: base.length })
        dispatch({ type: 'start', user, assistant })
        return mutateAsync({
          history: toApiHistory(base, text),
          assistantId: assistant.id,
        })
      })
    },
    [guard, mutateAsync],
  )

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      if (trimmed === '') return
      submit(trimmed, messages)
    },
    [messages, submit],
  )

  const retry = useCallback(() => {
    const last = messages.at(-1)
    const user = messages.at(-2)
    if (
      last?.role !== 'assistant' ||
      last.status !== 'error' ||
      user?.role !== 'user'
    )
      return
    const base = messages.slice(0, -2)
    submit(user.content, base, true)
  }, [messages, submit])

  const stop = useCallback(() => {
    controllerRef.current?.abort()
  }, [])

  const reset = useCallback(() => {
    generationRef.current += 1
    controllerRef.current?.abort()
    controllerRef.current = null
    dispatch({ type: 'reset' })
  }, [])

  return { messages, isPending, send, retry, stop, reset }
}
