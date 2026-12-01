import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { ResetPasswordForm } from './reset-password-form'

const refetch = vi.fn()
vi.mock('@/entities/session', () => ({
  useSession: () => ({ user: null, isPending: false, refetch }),
}))
vi.mock('@/shared/api', () => ({
  authClient: { resetPassword: vi.fn() },
}))

const reset = vi.mocked(authClient.resetPassword)
const ok = { data: { status: true }, error: null } as never
const fail = (status: number, code?: string) =>
  ({ data: null, error: { status, code } }) as never

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ResetPasswordForm token="abc" />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const submit = () => screen.getByRole('button', { name: 'Đặt mật khẩu mới' })
const PASSWORD = 'mot cum tu dai khac'

beforeEach(() => {
  reset.mockReset()
  refetch.mockReset().mockResolvedValue(undefined)
})

test('an 11 character password does not call the API', async () => {
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), '12345678901')
  await user.click(submit())
  expect(await screen.findByText('Mật khẩu cần ít nhất 12 ký tự')).toBeVisible()
  expect(reset).not.toHaveBeenCalled()
})

test('INVALID_TOKEN shows the expired link screen with a new link button', async () => {
  reset.mockResolvedValue(fail(400, 'INVALID_TOKEN'))
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
  await user.click(submit())
  expect(
    await screen.findByText('Link đặt lại đã hết hạn hoặc đã được dùng.'),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Xin link mới' })).toHaveAttribute(
    'href',
    '/forgot-password',
  )
})

test('PASSWORD_COMPROMISED shows the message at the password field', async () => {
  reset.mockResolvedValue(fail(400, 'PASSWORD_COMPROMISED'))
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
  await user.click(submit())
  expect(
    await screen.findByText(
      'Mật khẩu này đã bị lộ trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác.',
    ),
  ).toBeVisible()
  expect(screen.getByLabelText('Mật khẩu mới')).toHaveFocus()
})

test('429 shows the rate-limit message', async () => {
  reset.mockResolvedValue(fail(429))
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
})

test('success refetches the session and shows the success screen', async () => {
  reset.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
  await user.click(submit())
  expect(
    await screen.findByText(
      'Đã đặt mật khẩu mới. Mọi thiết bị đã được đăng xuất.',
    ),
  ).toBeVisible()
  expect(reset).toHaveBeenCalledWith({ token: 'abc', newPassword: PASSWORD })
  expect(refetch).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
    'href',
    '/login',
  )
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
})

test.each([
  ['rejects', () => Promise.reject(new Error('network'))],
  ['never resolves', () => new Promise(() => {})],
])(
  'the success screen shows even when the session refetch %s',
  async (_, refetchResult) => {
    reset.mockResolvedValue(ok)
    refetch.mockImplementation(refetchResult)
    const user = userEvent.setup()
    renderForm()
    await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
    await user.click(submit())
    expect(
      await screen.findByText(
        'Đã đặt mật khẩu mới. Mọi thiết bị đã được đăng xuất.',
      ),
    ).toBeVisible()
    expect(refetch).toHaveBeenCalledTimes(1)
  },
)

test('a fast double click sends one request', async () => {
  reset.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Mật khẩu mới'), PASSWORD)
  const button = submit()
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByRole('button', { name: 'Đang lưu…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(reset).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Đang lưu…' })).toBeDisabled()
})
