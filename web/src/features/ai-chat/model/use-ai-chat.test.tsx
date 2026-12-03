import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sseResponse } from '@/shared/lib/testing'
import { AI_CHAT_COPY } from './messages'
import { useAiChat } from './use-ai-chat'

const start = {
  type: 'message_start',
  message: {
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'x',
    content: [],
    stop_reason: null,
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  },
}
const blockStart = {
  type: 'content_block_start',
  index: 0,
  content_block: { type: 'text', text: '' },
}
const delta = (text: string) => ({
  type: 'content_block_delta',
  index: 0,
  delta: { type: 'text_delta', text },
})
const blockStop = { type: 'content_block_stop', index: 0 }
const end = (stop_reason: string) => [
  {
    type: 'message_delta',
    delta: { stop_reason, stop_sequence: null },
    usage: { output_tokens: 1 },
  },
  { type: 'message_stop' },
]
const okEvents = (...texts: string[]) => [
  start,
  blockStart,
  ...texts.map(delta),
  blockStop,
  ...end('end_turn'),
]

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const fetchMock = vi.fn()
const lastMessage = (r: { current: ReturnType<typeof useAiChat> }) =>
  r.current.messages.at(-1)!

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('useAiChat', () => {
  it('streams text and posts to the backend with credentials', async () => {
    const enc = new TextEncoder()
    const frame = (e: { type: string }) =>
      enc.encode(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
    let ctrl!: ReadableStreamDefaultController<Uint8Array>
    fetchMock.mockImplementation(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(c) {
              ctrl = c
              ;[start, blockStart, delta('Xin')].forEach((e) =>
                c.enqueue(frame(e)),
              )
            },
          }),
          { status: 200, headers: { 'content-type': 'text/event-stream' } },
        ),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(lastMessage(result).content).toBe('Xin'))
    expect(lastMessage(result).status).toBe('streaming')
    act(() => {
      ;[delta(' chào'), blockStop, ...end('end_turn')].forEach((e) =>
        ctrl.enqueue(frame(e)),
      )
      ctrl.close()
    })
    await waitFor(() => expect(lastMessage(result).status).toBe('done'))
    expect(lastMessage(result).content).toBe('Xin chào')
    expect(result.current.messages[0]).toMatchObject({
      role: 'user',
      content: 'hi',
    })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toBe('http://localhost:8080/api/v1/ai/v1/messages')
    expect(init.credentials).toBe('include')
  })

  it('sends once when send is called twice synchronously', async () => {
    fetchMock.mockImplementation(async () => sseResponse(okEvents('ok')))
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => {
      result.current.send('a')
      result.current.send('a')
    })
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(result.current.messages).toHaveLength(2)
  })

  it('clips a long answer in the history so the next send succeeds', async () => {
    fetchMock.mockImplementation(async () =>
      sseResponse(okEvents('x'.repeat(9000))),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('a'))
    await waitFor(() => expect(lastMessage(result).status).toBe('done'))
    act(() => result.current.send('b'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.isPending).toBe(false))
    const body = JSON.parse(fetchMock.mock.calls[1]![1].body as string)
    const assistant = body.messages.find(
      (m: { role: string }) => m.role === 'assistant',
    )
    expect(assistant.content.length).toBeLessThanOrEqual(8000)
    expect(lastMessage(result).status).toBe('done')
  })

  it('marks refusal', async () => {
    fetchMock.mockImplementation(async () =>
      sseResponse([
        start,
        blockStart,
        delta('x'),
        blockStop,
        ...end('refusal'),
      ]),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(lastMessage(result).status).toBe('refused'))
    expect(lastMessage(result).content).toBe(AI_CHAT_COPY.refused)
  })

  it('marks max_tokens as truncated', async () => {
    fetchMock.mockImplementation(async () =>
      sseResponse([
        start,
        blockStart,
        delta('x'),
        blockStop,
        ...end('max_tokens'),
      ]),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(lastMessage(result).status).toBe('truncated'))
  })

  it('maps a 429 JSON response to an error message', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            type: 'error',
            error: { type: 'rate_limit_error', message: 'x' },
          }),
          {
            status: 429,
            headers: { 'content-type': 'application/json' },
          },
        ),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(lastMessage(result).status).toBe('error'))
    expect(lastMessage(result).error).toBe(AI_CHAT_COPY.errors.rateLimited)
  })

  it('keeps partial text on a mid-stream error and drops it from the next history', async () => {
    fetchMock.mockImplementationOnce(async () =>
      sseResponse([
        start,
        blockStart,
        delta('Xin'),
        { type: 'error', error: { type: 'overloaded_error', message: 'x' } },
      ]),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('one'))
    await waitFor(() => expect(lastMessage(result).status).toBe('error'))
    expect(lastMessage(result).content).toBe('Xin')

    fetchMock.mockImplementationOnce(async () => sseResponse(okEvents('ok')))
    act(() => result.current.send('two'))
    await waitFor(() => expect(lastMessage(result).status).toBe('done'))
    const body = JSON.parse(fetchMock.mock.calls[1]![1].body as string)
    expect(body.messages).toEqual([{ role: 'user', content: 'two' }])
  })

  it('stop() while waiting yields stopped', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        }),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    act(() => result.current.stop())
    await waitFor(() => expect(lastMessage(result).status).toBe('stopped'))
  })

  it('retry() resends the last user message without duplicating it', async () => {
    fetchMock.mockImplementationOnce(
      async () => new Response('{}', { status: 503 }),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(lastMessage(result).status).toBe('error'))
    expect(lastMessage(result).error).toBe(AI_CHAT_COPY.errors.unavailable)

    fetchMock.mockImplementationOnce(async () => sseResponse(okEvents('ok')))
    act(() => result.current.retry())
    await waitFor(() => expect(lastMessage(result).status).toBe('done'))
    expect(result.current.messages.map((m) => m.role)).toEqual([
      'user',
      'assistant',
    ])
    expect(
      JSON.parse(fetchMock.mock.calls[1]![1].body as string).messages,
    ).toEqual([{ role: 'user', content: 'hi' }])
  })

  it('reset() cancels the stream and clears messages', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        }),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    act(() => result.current.reset())
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(result.current.messages).toEqual([])
  })

  it('blocks a second send while the post-reset request runs, even when the old one settles', async () => {
    const aborts: Array<() => void> = []
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          aborts.push(() => reject(new DOMException('Aborted', 'AbortError')))
          init.signal?.addEventListener('abort', () => {
            // Giữ request cũ "chưa xong" thêm một nhịp để dựng đúng thứ tự đua.
            setTimeout(
              () => reject(new DOMException('Aborted', 'AbortError')),
              20,
            )
          })
        }),
    )
    const { result } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('a'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    act(() => {
      result.current.reset()
      result.current.send('b')
    })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    // đợi request cũ settle
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    act(() => result.current.send('c'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.messages.map((m) => m.content)).toEqual(['b', ''])
    act(() => result.current.reset())
  })

  it('aborts the in-flight request on unmount', async () => {
    let signal: AbortSignal | undefined | null
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          signal = init.signal
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          )
        }),
    )
    const { result, unmount } = renderHook(() => useAiChat(), { wrapper })
    act(() => result.current.send('hi'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    unmount()
    expect(signal?.aborted).toBe(true)
  })
})
