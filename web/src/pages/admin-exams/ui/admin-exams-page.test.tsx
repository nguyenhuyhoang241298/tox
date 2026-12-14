import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { AdminExamsPage } from './admin-exams-page'

const refetchSession = vi.fn()
vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

// GET /admin/exams → list, POST /admin/exams → create
const list = vi.fn<() => Promise<unknown>>()
const create = vi.fn<(body: unknown) => Promise<unknown>>()
vi.mocked(apiRequest).mockImplementation(((
  method: string,
  _path: string,
  body?: unknown,
) => (method === 'GET' ? list() : create(body))) as never)

const EXAM = {
  id: 'e1',
  title: 'Đề luyện thi TOEIC® số 1',
  status: 'draft' as const,
  questionCount: 31,
  updatedAt: new Date().toISOString(),
}

function detail(title: string) {
  return {
    id: 'e2',
    title,
    description: null,
    status: 'draft' as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    publishedAt: null,
    groups: [],
  }
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={client}>
      <AdminExamsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  list.mockReset()
  create.mockReset()
  refetchSession.mockReset().mockResolvedValue(undefined)
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: false,
      role: 'editor',
    },
    sessionId: 's1',
    sessionCreatedAt: new Date(),
    isPending: false,
    refetch: refetchSession,
  })
})

test('liệt kê đề với số câu và trạng thái', async () => {
  list.mockResolvedValue([EXAM])
  renderPage()
  const row = (await screen.findByText(EXAM.title)).closest('li') as HTMLElement
  expect(within(row).getByText(/31\/200 câu/)).toBeInTheDocument()
  expect(within(row).getByText('Nháp')).toBeInTheDocument()
})

test('chưa có đề thì hiện hướng dẫn', async () => {
  list.mockResolvedValue([])
  renderPage()
  expect(
    await screen.findByRole('heading', { name: 'Chưa có đề nào' }),
  ).toBeInTheDocument()
})

test('lỗi máy chủ: thử lại một lần, rồi hiện nút thử lại', async () => {
  list.mockRejectedValueOnce(new ApiError(500, 'Lỗi máy chủ'))
  list.mockRejectedValueOnce(new ApiError(500, 'Lỗi máy chủ'))
  list.mockResolvedValueOnce([EXAM])
  const user = userEvent.setup()
  renderPage()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không tải được danh sách đề',
  )
  expect(list).toHaveBeenCalledTimes(2)
  await user.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText(EXAM.title)).toBeInTheDocument()
})

test('tạo đề: gửi tiêu đề, mô tả rỗng thành null, tải lại danh sách', async () => {
  list.mockResolvedValueOnce([]).mockResolvedValue([EXAM])
  create.mockResolvedValue(detail('Đề mới'))
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await user.type(screen.getByLabelText('Tiêu đề'), '  Đề mới  ')
  await user.click(screen.getByRole('button', { name: 'Tạo đề nháp' }))
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Đã tạo đề nháp “Đề mới”.',
  )
  expect(create).toHaveBeenCalledWith({ title: 'Đề mới', description: null })
  expect(await screen.findByText(EXAM.title)).toBeInTheDocument()
  expect(screen.queryByLabelText('Tiêu đề')).toBeNull()
})

test('tiêu đề trống báo lỗi, không gửi', async () => {
  list.mockResolvedValue([])
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await user.click(screen.getByRole('button', { name: 'Tạo đề nháp' }))
  expect(await screen.findByText('Nhập tiêu đề đề thi.')).toBeInTheDocument()
  expect(create).not.toHaveBeenCalled()
})

test('bấm hai lần liền chỉ gửi một request', async () => {
  list.mockResolvedValue([])
  create.mockReturnValue(new Promise(() => {}))
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await user.type(screen.getByLabelText('Tiêu đề'), 'Đề A')
  const submit = screen.getByRole('button', { name: 'Tạo đề nháp' })
  fireEvent.click(submit)
  fireEvent.click(submit)
  const pending = await screen.findByRole('button', { name: 'Đang tạo…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(create).toHaveBeenCalledTimes(1)
  expect(pending).toBeDisabled()
})

test('lỗi từ API hiện trong form', async () => {
  list.mockResolvedValue([])
  create.mockRejectedValue(
    new ApiError(403, 'Bạn không có quyền thực hiện thao tác này'),
  )
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await user.type(screen.getByLabelText('Tiêu đề'), 'Đề A')
  await user.click(screen.getByRole('button', { name: 'Tạo đề nháp' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn không có quyền thực hiện thao tác này',
  )
})

test('mở form thì con trỏ ở ô tiêu đề; hủy thì về nút Tạo đề', async () => {
  list.mockResolvedValue([])
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await vi.waitFor(() => expect(screen.getByLabelText('Tiêu đề')).toHaveFocus())
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  expect(screen.getByRole('button', { name: 'Tạo đề' })).toHaveFocus()
})

test('phiên hết hạn khi tải danh sách: làm mới session, không thử lại', async () => {
  list.mockRejectedValue(new ApiError(401, 'Bạn cần đăng nhập'))
  renderPage()
  await vi.waitFor(() => expect(refetchSession).toHaveBeenCalledTimes(1))
  expect(list).toHaveBeenCalledTimes(1)
})

test('phiên hết hạn khi tạo đề: làm mới session, không hiện lỗi trong form', async () => {
  list.mockResolvedValue([])
  create.mockRejectedValue(new ApiError(401, 'Bạn cần đăng nhập'))
  const user = userEvent.setup()
  renderPage()
  await user.click(await screen.findByRole('button', { name: 'Tạo đề' }))
  await user.type(screen.getByLabelText('Tiêu đề'), 'Đề A')
  await user.click(screen.getByRole('button', { name: 'Tạo đề nháp' }))
  await vi.waitFor(() => expect(refetchSession).toHaveBeenCalled())
  expect(screen.queryByRole('alert')).toBeNull()
})
