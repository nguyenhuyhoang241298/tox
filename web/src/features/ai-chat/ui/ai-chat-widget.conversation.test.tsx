import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { anthropicTextResponse } from '@/shared/lib/testing'
import { AI_CHAT_COPY } from '../model/messages'
import { AiChatWidget } from './ai-chat-widget'

// Hook thật + fetch giả: kiểm chứng hội thoại sống trong widget chứ không trong khung.
const fetchMock = vi.fn()

beforeEach(() => {
  localStorage.clear()
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () =>
    anthropicTextResponse('Chào ', 'bạn!'),
  )
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

function renderWidget() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AiChatWidget />
    </QueryClientProvider>,
  )
}

test('the conversation survives closing and reopening the panel', async () => {
  renderWidget()
  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  fireEvent.change(screen.getByPlaceholderText(AI_CHAT_COPY.placeholder), {
    target: { value: 'xin chào AI' },
  })
  fireEvent.keyDown(screen.getByPlaceholderText(AI_CHAT_COPY.placeholder), {
    key: 'Enter',
  })
  await vi.waitFor(() =>
    expect(screen.getByTestId('ai-chat-announcer')).toHaveTextContent(
      'Chào bạn!',
    ),
  )
  expect(screen.getByText('xin chào AI')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.close }))
  expect(screen.queryByText('xin chào AI')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: AI_CHAT_COPY.openLabel }))
  expect(screen.getByText('xin chào AI')).toBeInTheDocument()
  expect(screen.getAllByText('Chào bạn!').length).toBeGreaterThan(0)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})
