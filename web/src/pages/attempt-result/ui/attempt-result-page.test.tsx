import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AttemptResult } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { AttemptResultPage } from './attempt-result-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

function result(overrides: Partial<AttemptResult> = {}): AttemptResult {
  return {
    id: 'a1',
    examId: 'e1',
    title: 'Đề số 1',
    mode: 'reading',
    status: 'submitted',
    startedAt: '2026-12-18T10:00:00.000Z',
    deadlineAt: '2026-12-18T11:15:00.000Z',
    submittedAt: '2026-12-18T11:02:00.000Z',
    submitReason: 'user',
    durationMs: (62 * 60 + 5) * 1000,
    scoreIsEstimate: true,
    scoreTableVersion: 1,
    listeningCorrect: null,
    readingCorrect: 72,
    listeningScore: null,
    readingScore: 360,
    totalScore: null,
    overall: { correct: 72, wrong: 20, blank: 8, total: 100 },
    byPart: [
      { part: 5, correct: 25, wrong: 5, blank: 0, total: 30 },
      { part: 6, correct: 12, wrong: 4, blank: 0, total: 16 },
      { part: 7, correct: 35, wrong: 11, blank: 8, total: 54 },
    ],
    bySkillTag: [
      { skillTag: 'Từ loại', correct: 9, wrong: 1, blank: 0, total: 10 },
      { skillTag: 'Thì động từ', correct: 2, wrong: 4, blank: 0, total: 6 },
    ],
    ...overrides,
  }
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  const router = createMemoryRouter(
    [
      { path: '/attempts/:attemptId/result', element: <AttemptResultPage /> },
      { path: '/attempts/:attemptId', element: <p>Phòng thi</p> },
      { path: '/attempts/:attemptId/review', element: <p>Xem lại</p> },
      { path: '/tests/:examId', element: <p>Giới thiệu đề</p> },
    ],
    { initialEntries: ['/attempts/a1/result'] },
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

test('hiện điểm ước tính, đúng/sai/bỏ trống bằng chữ, theo Part và kỹ năng yếu nhất trước', async () => {
  vi.mocked(apiRequest).mockResolvedValue(result())
  renderPage()

  expect(
    await screen.findByRole('heading', { name: 'Đề số 1' }),
  ).toBeInTheDocument()
  expect(apiRequest).toHaveBeenCalledWith('GET', '/attempts/a1/result')
  expect(screen.getByText('Điểm Reading ước tính')).toBeInTheDocument()
  expect(screen.getByText('360')).toBeInTheDocument()
  expect(screen.getByText(/Làm trong 1 giờ 2 phút/)).toBeInTheDocument()
  expect(
    screen.getByText(/không phải điểm chính thức của ETS/),
  ).toBeInTheDocument()

  const tally = screen.getByText('Bỏ trống').closest('dl') as HTMLElement
  expect(tally).toHaveTextContent('Đúng72Sai20Bỏ trống8')

  expect(
    screen.getByRole('progressbar', { name: 'Part 5: số câu đúng' }),
  ).toHaveAttribute('aria-valuenow', '25')
  const skills = screen.getAllByRole('progressbar', { name: /: số câu đúng/ })
  expect(skills.at(-2)).toHaveAccessibleName('Thì động từ: số câu đúng')
  expect(skills.at(-1)).toHaveAccessibleName('Từ loại: số câu đúng')

  expect(screen.getByRole('link', { name: 'Xem lại bài' })).toHaveAttribute(
    'href',
    '/attempts/a1/review',
  )
  expect(screen.getByRole('link', { name: 'Làm lại đề này' })).toHaveAttribute(
    'href',
    '/tests/e1',
  )
})

test('nộp tự động khi hết giờ thì nói rõ', async () => {
  vi.mocked(apiRequest).mockResolvedValue(result({ submitReason: 'timeout' }))
  renderPage()
  expect(
    await screen.findByText(/Hết giờ nên bài được nộp tự động/),
  ).toBeInTheDocument()
})

test('lượt chưa nộp thì quay về phòng thi', async () => {
  vi.mocked(apiRequest).mockRejectedValue(new ApiError(409, 'Chưa nộp'))
  const router = renderPage()
  expect(await screen.findByText('Phòng thi')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/attempts/a1')
})

test('lượt không có hoặc của người khác', async () => {
  vi.mocked(apiRequest).mockRejectedValue(new ApiError(404, 'Không thấy'))
  renderPage()
  expect(
    await screen.findByRole('heading', { name: 'Không tìm thấy lượt làm bài' }),
  ).toBeInTheDocument()
})
