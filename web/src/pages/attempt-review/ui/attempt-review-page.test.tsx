import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AttemptReview, StudentQuestion } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { AttemptReviewPage } from './attempt-review-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

const question = (id: string, number: number, stem = ''): StudentQuestion => ({
  id,
  number,
  stem,
  letters: ['A', 'B', 'C', 'D'],
  options: { A: `${id} A`, B: `${id} B`, C: `${id} C`, D: `${id} D` },
})

const REVIEW: AttemptReview = {
  id: 'a1',
  examId: 'e1',
  title: 'Đề số 1',
  mode: 'reading',
  status: 'submitted',
  startedAt: '2026-12-18T10:00:00.000Z',
  deadlineAt: '2026-12-18T11:15:00.000Z',
  submittedAt: '2026-12-18T11:02:00.000Z',
  exam: {
    title: 'Đề số 1',
    mode: 'reading',
    questionCount: 3,
    groups: [
      {
        id: 'g1',
        part: 5,
        setType: 'incomplete_sentence',
        content: {},
        questions: [question('q1', 101, 'The report ------- on Monday.')],
      },
      {
        id: 'g2',
        part: 6,
        setType: 'text_completion',
        content: {
          passage: { kind: 'email', text: 'Dear team, {{1}} and {{2}}.' },
        },
        questions: [question('q2', 102), question('q3', 103)],
      },
    ],
  },
  questions: [
    {
      questionId: 'q1',
      number: 101,
      part: 5,
      choice: 'B',
      answer: 'B',
      correct: true,
      explanationVi: 'Cần động từ bị động.',
      evidence: [],
    },
    {
      questionId: 'q2',
      number: 102,
      part: 6,
      choice: 'A',
      answer: 'C',
      correct: false,
      explanationVi: 'Câu sau nói về kế hoạch đã xong.',
      evidence: ['The plan was finalized.'],
    },
    {
      questionId: 'q3',
      number: 103,
      part: 6,
      choice: null,
      answer: 'D',
      correct: false,
      explanationVi: null,
      evidence: [],
    },
  ],
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  })
  const router = createMemoryRouter(
    [
      { path: '/attempts/:attemptId/review', element: <AttemptReviewPage /> },
      { path: '/attempts/:attemptId', element: <p>Phòng thi</p> },
      { path: '/attempts/:attemptId/result', element: <p>Kết quả</p> },
    ],
    { initialEntries: ['/attempts/a1/review'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

const card = (number: number) =>
  screen.getByRole('article', { name: new RegExp(`^Câu ${number},`) })

// ReadingPassage cũng là <article> (không có tên): chỉ đếm thẻ câu hỏi
const cards = () => screen.getAllByRole('article', { name: /^Câu / })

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

test('đúng/sai/bỏ trống hiện bằng biểu tượng và chữ, không chỉ bằng màu', async () => {
  vi.mocked(apiRequest).mockResolvedValue(REVIEW)
  renderPage()
  await screen.findByRole('heading', { name: 'Đề số 1' })
  expect(apiRequest).toHaveBeenCalledWith('GET', '/attempts/a1/review')

  const right = card(101)
  expect(right).toHaveAccessibleName('Câu 101, đúng')
  expect(within(right).getByText('Đúng')).toBeInTheDocument()
  expect(within(right).getByRole('radio', { name: /q1 B/ })).toHaveTextContent(
    'Đáp án đúng',
  )
  expect(within(right).queryByText('Bạn chọn')).not.toBeInTheDocument()
  expect(within(right).getByText('Cần động từ bị động.')).toBeInTheDocument()

  const wrong = card(102)
  expect(wrong).toHaveAccessibleName('Câu 102, sai')
  expect(within(wrong).getByRole('radio', { name: /q2 A/ })).toHaveTextContent(
    'Bạn chọn',
  )
  expect(within(wrong).getByRole('radio', { name: /q2 C/ })).toHaveTextContent(
    'Đáp án đúng',
  )
  expect(within(wrong).getByText('The plan was finalized.')).toBeInTheDocument()
  for (const option of within(wrong).getAllByRole('radio')) {
    expect(option).toBeDisabled()
  }

  const blank = card(103)
  expect(blank).toHaveAccessibleName('Câu 103, bỏ trống')
  expect(
    within(blank).getByText('Bạn bỏ trống câu này. Đáp án đúng là D.'),
  ).toBeInTheDocument()

  // Part 6: đoạn văn hiện với số câu ở chỗ trống
  expect(screen.getByText('(102) ______')).toBeInTheDocument()
})

test('lọc theo câu sai, bỏ trống, đúng', async () => {
  vi.mocked(apiRequest).mockResolvedValue(REVIEW)
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('heading', { name: 'Đề số 1' })

  await user.click(screen.getByRole('button', { name: 'Sai (1)' }))
  expect(screen.getByRole('button', { name: 'Sai (1)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(cards()).toHaveLength(1)
  expect(card(102)).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Đúng (1)' }))
  expect(cards()).toHaveLength(1)
  expect(card(101)).toBeInTheDocument()
  // Nhóm Part 5 không có đoạn văn
  expect(screen.queryByText(/______/)).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Tất cả (3)' }))
  expect(cards()).toHaveLength(3)
})

test('chưa nộp thì không xem được đáp án: quay về phòng thi', async () => {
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
