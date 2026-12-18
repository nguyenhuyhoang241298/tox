import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { CatalogExam } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { TestsPage } from './tests-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

const READING = {
  mode: 'reading' as const,
  questionCount: 100,
  durationMinutes: 75,
  parts: [
    { part: 5, questionCount: 30 },
    { part: 6, questionCount: 16 },
    { part: 7, questionCount: 54 },
  ],
}

function exam(
  id: string,
  title: string,
  progress: Partial<CatalogExam['progress']> = {},
): CatalogExam {
  return {
    id,
    title,
    description: null,
    modes: [READING],
    progress: { inProgress: null, lastSubmitted: null, ...progress },
  }
}

const NEW = exam('e1', 'Đề số 1')
const DOING = exam('e2', 'Đề số 2', {
  inProgress: { id: 'a2', deadlineAt: new Date().toISOString() },
})
const DONE = exam('e3', 'Đề số 3', {
  lastSubmitted: {
    id: 'a3',
    submittedAt: new Date().toISOString(),
    readingScore: 395,
    totalScore: null,
  },
})

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  const router = createMemoryRouter(
    [
      { path: '/tests', element: <TestsPage /> },
      { path: '/tests/:examId', element: <p>Giới thiệu đề</p> },
      { path: '/attempts/:attemptId', element: <p>Phòng thi</p> },
    ],
    { initialEntries: ['/tests'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

const card = async (title: string) =>
  (await screen.findByRole('link', { name: title })).closest(
    'li',
  ) as HTMLElement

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

test('mỗi đề hiện chế độ, số câu, thời gian và trạng thái', async () => {
  vi.mocked(apiRequest).mockResolvedValue([NEW, DOING, DONE])
  renderPage()
  expect(apiRequest).toHaveBeenCalledWith('GET', '/exams')

  const fresh = await card('Đề số 1')
  expect(
    within(fresh).getByText('Reading · 100 câu · 75 phút'),
  ).toBeInTheDocument()
  expect(within(fresh).getByText('Chưa làm')).toBeInTheDocument()

  expect(
    within(await card('Đề số 2')).getByText('Đang làm dở'),
  ).toBeInTheDocument()

  const done = await card('Đề số 3')
  expect(within(done).getByText('Đã làm')).toBeInTheDocument()
  expect(within(done).getByText(/Lần gần nhất:/)).toHaveTextContent(
    '395 điểm ước tính',
  )
})

test('đề chưa làm: "Bắt đầu" mở trang giới thiệu đề, chưa tạo lượt', async () => {
  vi.mocked(apiRequest).mockResolvedValue([NEW])
  const user = userEvent.setup()
  const router = renderPage()
  await user.click(
    within(await card('Đề số 1')).getByRole('link', { name: /Bắt đầu/ }),
  )
  expect(router.state.location.pathname).toBe('/tests/e1')
  expect(apiRequest).toHaveBeenCalledTimes(1)
})

test('đề đang làm dở: "Làm tiếp" mở thẳng lượt đó', async () => {
  vi.mocked(apiRequest).mockResolvedValue([DOING])
  const user = userEvent.setup()
  const router = renderPage()
  await user.click(
    within(await card('Đề số 2')).getByRole('link', { name: /Làm tiếp/ }),
  )
  expect(router.state.location.pathname).toBe('/attempts/a2')
})

test('đề đã làm: nút "Làm lại" về trang giới thiệu đề', async () => {
  vi.mocked(apiRequest).mockResolvedValue([DONE])
  renderPage()
  expect(
    within(await card('Đề số 3')).getByRole('link', { name: /Làm lại/ }),
  ).toHaveAttribute('href', '/tests/e3')
})

test('chưa có đề nào được xuất bản', async () => {
  vi.mocked(apiRequest).mockResolvedValue([])
  renderPage()
  expect(
    await screen.findByRole('heading', { name: 'Chưa có đề nào' }),
  ).toBeInTheDocument()
})

test('lỗi tải kho đề thì có nút thử lại', async () => {
  vi.mocked(apiRequest)
    .mockRejectedValueOnce(new ApiError(500, 'Lỗi máy chủ'))
    .mockRejectedValueOnce(new ApiError(500, 'Lỗi máy chủ'))
    .mockResolvedValueOnce([NEW])
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không tải được kho đề',
  )
  await user.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(
    await screen.findByRole('link', { name: 'Đề số 1' }),
  ).toBeInTheDocument()
})
