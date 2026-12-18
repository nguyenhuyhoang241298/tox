import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AttemptHistoryItem } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { apiRequest } from '@/shared/api'
import { HistoryPage } from './history-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

function item(
  id: string,
  title: string,
  overrides: Partial<AttemptHistoryItem> = {},
): AttemptHistoryItem {
  return {
    id,
    examId: 'e1',
    title,
    mode: 'reading',
    status: 'submitted',
    startedAt: '2026-12-18T10:00:00.000Z',
    deadlineAt: '2026-12-18T11:15:00.000Z',
    submittedAt: '2026-12-18T11:02:00.000Z',
    submitReason: 'user',
    readingCorrect: 72,
    readingScore: 360,
    listeningScore: null,
    totalScore: null,
    ...overrides,
  }
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  const router = createMemoryRouter(
    [
      { path: '/history', element: <HistoryPage /> },
      { path: '/attempts/:attemptId/result', element: <p>Trang kết quả</p> },
      { path: '/attempts/:attemptId/review', element: <p>Trang xem lại</p> },
      { path: '/tests', element: <p>Kho đề</p> },
    ],
    { initialEntries: ['/history'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  vi.mocked(apiRequest).mockReset()
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: false,
      role: 'student',
    },
    sessionId: 's1',
    sessionCreatedAt: new Date(),
    isPending: false,
    refetch: vi.fn().mockResolvedValue(undefined),
  })
})

test('liệt kê lượt đã nộp và mở lại được lượt cũ', async () => {
  vi.mocked(apiRequest).mockResolvedValue([
    item('a2', 'Đề số 2', { submitReason: 'timeout', readingScore: 410 }),
    item('a1', 'Đề số 1'),
  ])
  const user = userEvent.setup()
  const router = renderPage()

  const list = await screen.findByRole('list', { name: 'Các lượt đã nộp' })
  expect(apiRequest).toHaveBeenCalledWith('GET', '/attempts')
  const rows = within(list).getAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('Đề số 2')
  expect(rows[0]).toHaveTextContent('410 điểm ước tính')
  expect(rows[0]).toHaveTextContent('Nộp tự động khi hết giờ')
  expect(rows[1]).toHaveTextContent('360 điểm ước tính · đúng 72 câu')

  await user.click(screen.getByRole('link', { name: /Xem lại\s*Đề số 1/ }))
  expect(await screen.findByText('Trang xem lại')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/attempts/a1/review')
})

test('nút Kết quả mở trang kết quả của lượt', async () => {
  vi.mocked(apiRequest).mockResolvedValue([item('a1', 'Đề số 1')])
  renderPage()
  expect(
    await screen.findByRole('link', { name: /Kết quả\s*Đề số 1/ }),
  ).toHaveAttribute('href', '/attempts/a1/result')
})

test('chưa nộp bài nào thì mời vào kho đề', async () => {
  vi.mocked(apiRequest).mockResolvedValue([])
  renderPage()
  expect(
    await screen.findByRole('heading', { name: 'Bạn chưa nộp bài nào' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Vào kho đề' })).toHaveAttribute(
    'href',
    '/tests',
  )
})
