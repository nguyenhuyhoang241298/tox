import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AttemptSummary, CatalogExam } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { ExamIntroPage } from './exam-intro-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

// GET /exams/:id → get(), POST /attempts → start(body)
const get = vi.fn<() => Promise<unknown>>()
const start = vi.fn<(body: unknown) => Promise<unknown>>()
vi.mocked(apiRequest).mockImplementation(((
  method: string,
  _path: string,
  body?: unknown,
) => (method === 'GET' ? get() : start(body))) as never)

const EXAM: CatalogExam = {
  id: 'e1',
  title: 'Đề số 1',
  description: 'Đề luyện Reading đầu tiên.',
  modes: [
    {
      mode: 'reading',
      questionCount: 100,
      durationMinutes: 75,
      parts: [
        { part: 5, questionCount: 30 },
        { part: 6, questionCount: 16 },
        { part: 7, questionCount: 54 },
      ],
    },
  ],
  progress: { inProgress: null, lastSubmitted: null },
}

const ATTEMPT: AttemptSummary = {
  id: 'a1',
  examId: 'e1',
  title: 'Đề số 1',
  mode: 'reading',
  status: 'in_progress',
  startedAt: new Date().toISOString(),
  deadlineAt: new Date().toISOString(),
  submittedAt: null,
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })
  const router = createMemoryRouter(
    [
      { path: '/tests', element: <p>Kho đề</p> },
      { path: '/tests/:examId', element: <ExamIntroPage /> },
      { path: '/attempts/:attemptId', element: <p>Phòng thi</p> },
    ],
    { initialEntries: ['/tests/e1'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

beforeEach(() => {
  get.mockReset()
  start.mockReset()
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

test('hiện cấu trúc Part, thời gian và quy định', async () => {
  get.mockResolvedValue(EXAM)
  renderPage()
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Đề số 1' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Reading · 100 câu · 75 phút')).toBeInTheDocument()
  const parts = screen.getByRole('list', { name: 'Cấu trúc đề' })
  expect(parts).toHaveTextContent('Part 5 · Hoàn thành câu30 câu')
  expect(parts).toHaveTextContent('Part 7')
  expect(screen.getByText(/bài được nộp tự động/)).toBeInTheDocument()
  expect(screen.getByText(/điểm ước tính/)).toBeInTheDocument()
})

test('bấm "Bắt đầu làm bài" hai lần chỉ tạo một lượt rồi vào phòng thi', async () => {
  get.mockResolvedValue(EXAM)
  let resolve: (value: AttemptSummary) => void = () => undefined
  start.mockReturnValue(
    new Promise<AttemptSummary>((r) => {
      resolve = r
    }),
  )
  const router = renderPage()
  const button = await screen.findByRole('button', { name: 'Bắt đầu làm bài' })
  // Hai cú bấm liền nhau, trước khi React kịp vẽ lại nút ở trạng thái đang gửi
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(start).toHaveBeenCalled())
  expect(
    await screen.findByRole('button', { name: 'Đang mở phòng thi…' }),
  ).toBeDisabled()
  expect(start).toHaveBeenCalledTimes(1)
  expect(start).toHaveBeenCalledWith({ examId: 'e1', mode: 'reading' })

  resolve(ATTEMPT)
  expect(await screen.findByText('Phòng thi')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/attempts/a1')
})

test('đang có lượt làm dở thì nút là "Làm tiếp", không tạo lượt mới', async () => {
  get.mockResolvedValue({
    ...EXAM,
    progress: {
      inProgress: { id: 'a9', deadlineAt: new Date().toISOString() },
      lastSubmitted: null,
    },
  })
  const user = userEvent.setup()
  const router = renderPage()
  await user.click(await screen.findByRole('link', { name: 'Làm tiếp' }))
  expect(router.state.location.pathname).toBe('/attempts/a9')
  expect(start).not.toHaveBeenCalled()
})

test('không bắt đầu được thì báo lỗi và cho bấm lại', async () => {
  get.mockResolvedValue(EXAM)
  start.mockRejectedValueOnce(
    new ApiError(409, 'Đề chưa có phần nghe, hiện chỉ làm được chế độ Reading'),
  )
  start.mockResolvedValueOnce(ATTEMPT)
  const user = userEvent.setup()
  renderPage()
  await user.click(
    await screen.findByRole('button', { name: 'Bắt đầu làm bài' }),
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'hiện chỉ làm được chế độ Reading',
  )
  await user.click(screen.getByRole('button', { name: 'Bắt đầu làm bài' }))
  expect(await screen.findByText('Phòng thi')).toBeInTheDocument()
  expect(start).toHaveBeenCalledTimes(2)
})

test('đề không có hoặc đã ngừng xuất bản', async () => {
  get.mockRejectedValue(new ApiError(404, 'Không tìm thấy đề'))
  renderPage()
  expect(
    await screen.findByRole('heading', { name: 'Không tìm thấy đề' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Kho đề' })).toHaveAttribute(
    'href',
    '/tests',
  )
})
