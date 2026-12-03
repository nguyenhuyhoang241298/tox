import { fireEvent, render, screen, within } from '@testing-library/react'
import { useIsMobile } from '@/shared/lib'
import { AI_CHAT_COPY } from '../model/messages'
import type { ChatMessage } from '../model/conversation'
import { useAiChat } from '../model/use-ai-chat'
import { AiChatWidget } from './ai-chat-widget'

vi.mock('../model/use-ai-chat', () => ({ useAiChat: vi.fn() }))
vi.mock('@/shared/lib', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/lib')>()),
  useIsMobile: vi.fn(() => false),
}))

const send = vi.fn()
const retry = vi.fn()
const stop = vi.fn()
const reset = vi.fn()

function mockChat(messages: ChatMessage[] = [], isPending = false) {
  vi.mocked(useAiChat).mockReturnValue({
    messages,
    isPending,
    send,
    retry,
    stop,
    reset,
  })
}

const assistant = (
  content: string,
  status: ChatMessage['status'] = 'done',
  extra: Partial<ChatMessage> = {},
): ChatMessage => ({
  id: crypto.randomUUID(),
  role: 'assistant',
  content,
  status,
  ...extra,
})
const user = (content: string): ChatMessage => ({
  id: crypto.randomUUID(),
  role: 'user',
  content,
  status: 'done',
})

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(useIsMobile).mockReturnValue(false)
  mockChat()
})

function openPanel() {
  render(<AiChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
}

// Tin nằm ngoài vùng đọc sr-only (vùng đó lặp lại tin hoàn tất cho trình đọc màn hình).
const announcer = () => screen.getByTestId('ai-chat-announcer')
const visible = (text: string) =>
  screen.getAllByText(text).find((el) => !announcer().contains(el))!

const box = () => screen.getByPlaceholderText(AI_CHAT_COPY.placeholder)

test('opens the panel with greeting and three suggestions; a suggestion sends its text', () => {
  openPanel()
  expect(screen.getByText(AI_CHAT_COPY.title)).toBeInTheDocument()
  expect(screen.getByText(AI_CHAT_COPY.greeting)).toBeInTheDocument()
  for (const s of AI_CHAT_COPY.suggestions)
    expect(screen.getByRole('button', { name: s })).toBeInTheDocument()
  fireEvent.click(
    screen.getByRole('button', { name: AI_CHAT_COPY.suggestions[1] }),
  )
  expect(send).toHaveBeenCalledWith(AI_CHAT_COPY.suggestions[1])
})

test('focuses the input on open', () => {
  openPanel()
  expect(box()).toHaveFocus()
})

test('privacy notice shows once; dismissing hides it for later renders', () => {
  const first = render(<AiChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  expect(screen.getByText(AI_CHAT_COPY.privacyNotice)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.privacyAck }))
  expect(screen.queryByText(AI_CHAT_COPY.privacyNotice)).toBeNull()
  first.unmount()
  openPanel()
  expect(screen.queryByText(AI_CHAT_COPY.privacyNotice)).toBeNull()
})

test('Enter sends and clears; Shift+Enter does not send', () => {
  openPanel()
  fireEvent.change(box(), { target: { value: 'hello' } })
  fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
  expect(send).not.toHaveBeenCalled()
  fireEvent.keyDown(box(), { key: 'Enter' })
  expect(send).toHaveBeenCalledWith('hello')
  expect(box()).toHaveValue('')
})

test('Enter during IME composition does not send', () => {
  openPanel()
  fireEvent.change(box(), { target: { value: 'xin chao' } })
  fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
  expect(send).not.toHaveBeenCalled()
})

test('two synchronous clicks on Gửi send once', () => {
  openPanel()
  fireEvent.change(box(), { target: { value: 'hello' } })
  const button = screen.getByRole('button', { name: AI_CHAT_COPY.send })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(send).toHaveBeenCalledTimes(1)
})

test('while pending: Enter does not send and the button becomes Dừng', () => {
  mockChat([user('hi'), assistant('', 'streaming')], true)
  openPanel()
  fireEvent.change(box(), { target: { value: 'more' } })
  fireEvent.keyDown(box(), { key: 'Enter' })
  expect(send).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: AI_CHAT_COPY.send })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.stop }))
  expect(stop).toHaveBeenCalledTimes(1)
})

test('shows a counter from 1800 characters and caps the input at 2000', () => {
  openPanel()
  expect(box()).toHaveAttribute('maxLength', '2000')
  expect(screen.queryByText(/\/2000$/)).toBeNull()
  fireEvent.change(box(), { target: { value: 'a'.repeat(1800) } })
  expect(screen.getByText('1800/2000')).toBeInTheDocument()
})

test('error message shows copy and Thử lại, which calls retry', () => {
  mockChat([user('hi'), assistant('', 'error', { error: 'Lỗi mạng.' })])
  openPanel()
  expect(visible('Lỗi mạng.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.retry }))
  expect(retry).toHaveBeenCalledTimes(1)
})

test('only the last assistant message offers Thử lại', () => {
  mockChat([
    user('a'),
    assistant('', 'error', { error: 'Lỗi 1.' }),
    user('b'),
    assistant('', 'error', { error: 'Lỗi 2.' }),
  ])
  openPanel()
  expect(
    screen.getAllByRole('button', { name: AI_CHAT_COPY.retry }),
  ).toHaveLength(1)
})

test('stopped and truncated notes show beneath partial text', () => {
  mockChat([
    user('a'),
    assistant('một nửa', 'stopped'),
    user('b'),
    assistant('cắt', 'truncated'),
  ])
  openPanel()
  expect(screen.getByText('một nửa')).toBeInTheDocument()
  expect(screen.getByText(AI_CHAT_COPY.stopped)).toBeInTheDocument()
  expect(screen.getByText(AI_CHAT_COPY.truncated)).toBeInTheDocument()
})

test('assistant markdown renders; raw HTML shows as text; links open in a new tab', () => {
  mockChat([
    user('q'),
    assistant(
      'Đây là **đậm** và <script>alert(1)</script> [link](https://example.com)',
    ),
  ])
  const { container } = render(<AiChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  expect(screen.getByText('đậm').tagName).toBe('STRONG')
  expect(container.ownerDocument.querySelector('script')).toBeNull()
  expect(document.body).toHaveTextContent('<script>alert(1)</script>')
  const link = screen.getByRole('link', { name: 'link' })
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
})

test('markdown images are not rendered (no external loads)', () => {
  mockChat([user('q'), assistant('Xem ![ảnh](https://evil.example/p.png) nhé')])
  const { container } = render(<AiChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  expect(container.ownerDocument.querySelector('img')).toBeNull()
  expect(screen.getByText('Xem nhé')).toBeInTheDocument()
})

test('user messages render as plain text', () => {
  mockChat([user('**không đậm**'), assistant('ok')])
  openPanel()
  expect(screen.getByText('**không đậm**')).toBeInTheDocument()
})

test('message bubbles can wrap long words', () => {
  mockChat([
    user('x'.repeat(300)),
    assistant('https://example.com/' + 'a'.repeat(300)),
  ])
  openPanel()
  const bubble = screen.getByText('x'.repeat(300))
  expect(bubble).toHaveClass('break-words', 'min-w-0')
})

test('screen readers hear the AI message only once it completes', () => {
  mockChat([user('hi'), assistant('xin', 'streaming')], true)
  const view = render(<AiChatWidget />)
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  expect(announcer()).toHaveAttribute('aria-live', 'polite')
  expect(announcer()).toBeEmptyDOMElement()
  // Không còn vùng live bao quanh tin đang stream
  expect(screen.getByText('xin').closest('[aria-live]')).toBeNull()
  mockChat([user('hi'), assistant('xin chào bạn', 'done')])
  view.rerender(<AiChatWidget />)
  expect(announcer()).toHaveTextContent('xin chào bạn')
})

test('the completion announcement includes the stopped note', () => {
  mockChat([user('hi'), assistant('một nửa', 'stopped')])
  openPanel()
  expect(announcer()).toHaveTextContent(`một nửa ${AI_CHAT_COPY.stopped}`)
})

test('Cuộc trò chuyện mới calls reset', () => {
  openPanel()
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.newChat }))
  expect(reset).toHaveBeenCalledTimes(1)
})

test('Esc closes the panel and returns focus to the bubble', () => {
  openPanel()
  fireEvent.keyDown(box(), { key: 'Escape' })
  expect(screen.queryByText(AI_CHAT_COPY.title)).toBeNull()
  expect(
    screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }),
  ).toHaveFocus()
})

test('Đóng closes the panel', () => {
  openPanel()
  const dialog = screen.getByRole('dialog')
  fireEvent.click(
    within(dialog).getByRole('button', { name: AI_CHAT_COPY.close }),
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('mobile: the panel opens as a sheet dialog titled Trợ lý TOX', () => {
  vi.mocked(useIsMobile).mockReturnValue(true)
  openPanel()
  expect(
    screen.getByRole('dialog', { name: AI_CHAT_COPY.title }),
  ).toBeInTheDocument()
  expect(box()).toHaveFocus()
})
