import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { AnswerInput, AttemptDetail } from '@/entities/attempt'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { ExamRoomPage } from './exam-room-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

// GET /attempts/a1 → load(), PATCH .../answers → save(body), POST .../submit → submitCall()
const load = vi.fn<() => Promise<unknown>>()
const save = vi.fn<(body: { answers: AnswerInput[] }) => Promise<unknown>>()
const submitCall = vi.fn<() => Promise<unknown>>()
vi.mocked(apiRequest).mockImplementation(((
  method: string,
  _path: string,
  body?: unknown,
) => {
  if (method === 'GET') return load()
  if (method === 'PATCH') return save(body as { answers: AnswerInput[] })
  return submitCall()
}) as never)

const question = (id: string, number: number, stem = '') => ({
  id,
  number,
  stem,
  letters: ['A', 'B', 'C', 'D'] as const,
  options: {
    A: `${id} lựa chọn A`,
    B: `${id} lựa chọn B`,
    C: `${id} lựa chọn C`,
    D: `${id} lựa chọn D`,
  },
})

function attempt(overrides: Partial<AttemptDetail> = {}): AttemptDetail {
  const now = Date.now()
  return {
    id: 'a1',
    examId: 'e1',
    title: 'Đề số 1',
    mode: 'reading',
    status: 'in_progress',
    startedAt: new Date(now).toISOString(),
    deadlineAt: new Date(now + 75 * 60_000).toISOString(),
    submittedAt: null,
    serverNow: new Date(now).toISOString(),
    answers: [],
    exam: {
      title: 'Đề số 1',
      mode: 'reading',
      questionCount: 4,
      groups: [
        {
          id: 'g1',
          part: 5,
          setType: 'incomplete_sentence',
          content: {},
          questions: [
            {
              ...question('q1', 101, 'The report ------- on Monday.'),
              letters: ['A', 'B', 'C', 'D'],
            },
          ],
        },
        {
          id: 'g2',
          part: 5,
          setType: 'incomplete_sentence',
          content: {},
          questions: [
            {
              ...question('q2', 102, 'Please ------- the form.'),
              letters: ['A', 'B', 'C', 'D'],
            },
          ],
        },
        {
          id: 'g3',
          part: 6,
          setType: 'text_completion',
          content: {
            passage: {
              kind: 'email',
              text: 'Dear team, {{1}} thanks.\n\nBest, {{2}}',
            },
          },
          questions: [
            { ...question('q3', 103), letters: ['A', 'B', 'C', 'D'] },
            { ...question('q4', 104), letters: ['A', 'B', 'C', 'D'] },
          ],
        },
      ],
    },
    ...overrides,
  }
}

function renderRoom() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })
  const router = createMemoryRouter(
    [
      { path: '/attempts/:attemptId', element: <ExamRoomPage /> },
      { path: '/attempts/:attemptId/result', element: <p>Trang kết quả</p> },
    ],
    { initialEntries: ['/attempts/a1'] },
  )
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, unmount: view.unmount }
}

const option = (name: RegExp) => screen.getByRole('radio', { name })
const press = (key: string) => fireEvent.keyDown(window, { key })
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    value: online,
  })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  localStorage.clear()
  load.mockReset()
  save.mockReset().mockImplementation(async () => ({
    saved: 1,
    serverNow: new Date().toISOString(),
  }))
  submitCall.mockReset().mockResolvedValue({})
  setOnline(true)
  // onlineManager của TanStack Query dùng chung cả file: test mất mạng trước đó để nó ở trạng thái offline
  onlineManager.setOnline(true)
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

afterEach(() => {
  vi.useRealTimers()
})

test('phím 1–4 / A–D chọn đáp án, ←/→ chuyển câu, đồng hồ theo giờ server', async () => {
  load.mockResolvedValue(attempt())
  renderRoom()
  expect(
    await screen.findByText('The report ------- on Monday.'),
  ).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('75:00')

  press('2')
  expect(option(/q1 lựa chọn B/)).toHaveAttribute('aria-checked', 'true')
  press('ArrowRight')
  expect(screen.getByText('Please ------- the form.')).toBeInTheDocument()
  press('c')
  expect(option(/q2 lựa chọn C/)).toHaveAttribute('aria-checked', 'true')
  press('ArrowLeft')
  expect(option(/q1 lựa chọn B/)).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByText(/2\/4 câu đã làm/)).toBeInTheDocument()
})

test('tự lưu: gom thay đổi rồi gửi server sau 1,5 giây', async () => {
  load.mockResolvedValue(attempt())
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  fireEvent.click(option(/q1 lựa chọn A/))
  fireEvent.click(option(/q1 lựa chọn D/))
  expect(save).not.toHaveBeenCalled()
  await tick(1600)
  expect(save).toHaveBeenCalledTimes(1)
  expect(save.mock.calls[0]?.[0].answers).toEqual([
    expect.objectContaining({ questionId: 'q1', choice: 'D', changeCount: 1 }),
  ])
})

test('tải lại trang giữ đáp án chưa kịp gửi, rồi gửi tiếp', async () => {
  load.mockResolvedValue(attempt())
  const first = renderRoom()
  await screen.findByText('The report ------- on Monday.')
  fireEvent.click(option(/q1 lựa chọn C/))
  // Đóng trang trước khi kịp gửi (keepalive cũng hỏng)
  save.mockRejectedValue(new ApiError(0, 'mất mạng'))
  first.unmount()

  save.mockReset().mockImplementation(async () => ({
    saved: 1,
    serverNow: new Date().toISOString(),
  }))
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  expect(option(/q1 lựa chọn C/)).toHaveAttribute('aria-checked', 'true')
  await tick(1600)
  expect(save).toHaveBeenCalledWith({
    answers: [expect.objectContaining({ questionId: 'q1', choice: 'C' })],
  })
})

test('mất mạng: báo đáp án vẫn giữ trên máy; có mạng lại thì gửi tiếp', async () => {
  load.mockResolvedValue(attempt())
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  setOnline(false)
  save.mockRejectedValueOnce(new ApiError(0, 'mất mạng'))
  fireEvent.click(option(/q1 lựa chọn B/))
  await tick(1600)
  expect(
    await screen.findByText('Đang mất mạng, đáp án vẫn được giữ trên máy này.'),
  ).toBeInTheDocument()

  act(() => setOnline(true))
  await tick(0)
  expect(save).toHaveBeenCalledTimes(2)
  expect(save.mock.calls[1]?.[0].answers).toEqual([
    expect.objectContaining({ questionId: 'q1', choice: 'B' }),
  ])
  expect(
    screen.queryByText('Đang mất mạng, đáp án vẫn được giữ trên máy này.'),
  ).toBeNull()
})

test('nộp bài: hộp xác nhận đếm câu bỏ trống và đánh dấu, gửi nốt đáp án rồi nộp', async () => {
  load.mockResolvedValue(attempt())
  const { router } = renderRoom()
  await screen.findByText('The report ------- on Monday.')
  press('a')
  fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu' }))
  fireEvent.click(screen.getByRole('button', { name: /Nộp bài/ }))
  const dialog = await screen.findByRole('alertdialog')
  expect(dialog).toHaveTextContent('Bạn còn 3 câu bỏ trống và 1 câu đánh dấu.')
  // Bàn phím tắt khi hộp thoại mở
  press('b')
  expect(
    screen.getByRole('radio', { name: /q1 lựa chọn A/, hidden: true }),
  ).toHaveAttribute('aria-checked', 'true')

  fireEvent.click(within(dialog).getByRole('button', { name: 'Nộp bài' }))
  expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
  expect(save).toHaveBeenCalledWith({
    answers: [
      expect.objectContaining({
        questionId: 'q1',
        choice: 'A',
        isMarked: true,
      }),
    ],
  })
  expect(submitCall).toHaveBeenCalledTimes(1)
  expect(save.mock.invocationCallOrder[0]).toBeLessThan(
    submitCall.mock.invocationCallOrder[0] ?? 0,
  )
  expect(router.state.location.pathname).toBe('/attempts/a1/result')
  expect(localStorage.getItem('tox.attempt.a1')).toBeNull()
})

test('nộp lúc mất mạng: không nộp thiếu, báo giữ đáp án trên máy', async () => {
  load.mockResolvedValue(attempt())
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  setOnline(false)
  save.mockRejectedValue(new ApiError(0, 'mất mạng'))
  press('a')
  fireEvent.click(screen.getByRole('button', { name: /Nộp bài/ }))
  fireEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Nộp bài',
    }),
  )
  expect(await screen.findByText(/nên chưa nộp/)).toBeInTheDocument()
  expect(submitCall).not.toHaveBeenCalled()
})

test('hết giờ thì tự nộp và sang trang kết quả', async () => {
  const now = Date.now()
  load.mockResolvedValue(
    attempt({
      deadlineAt: new Date(now + 3_000).toISOString(),
      serverNow: new Date(now).toISOString(),
    }),
  )
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  press('d')
  await tick(3_500)
  expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
  expect(save).toHaveBeenCalledWith({
    answers: [expect.objectContaining({ questionId: 'q1', choice: 'D' })],
  })
  expect(submitCall).toHaveBeenCalledTimes(1)
})

test('Part 6: đoạn văn hiện chỗ trống theo số câu, có tab Đoạn văn / Câu hỏi', async () => {
  load.mockResolvedValue(attempt())
  renderRoom()
  await screen.findByText('The report ------- on Monday.')
  press('ArrowRight')
  press('ArrowRight')
  expect(screen.getByRole('tab', { name: 'Đoạn văn' })).toBeInTheDocument()
  expect(screen.getByText('(103) ______')).toHaveAttribute(
    'aria-current',
    'true',
  )
  expect(screen.getByText('(104) ______')).toBeInTheDocument()
  expect(
    screen.getByText('Chọn đáp án cho chỗ trống (103) trong đoạn văn.'),
  ).toBeInTheDocument()
})

test('lượt đã nộp thì sang thẳng trang kết quả', async () => {
  load.mockResolvedValue(
    attempt({ status: 'submitted', submittedAt: new Date().toISOString() }),
  )
  renderRoom()
  expect(await screen.findByText('Trang kết quả')).toBeInTheDocument()
})

test('lượt không có hoặc của người khác', async () => {
  load.mockRejectedValue(new ApiError(404, 'Không tìm thấy lượt làm bài'))
  renderRoom()
  expect(
    await screen.findByRole('heading', { name: 'Không tìm thấy lượt làm bài' }),
  ).toBeInTheDocument()
})
