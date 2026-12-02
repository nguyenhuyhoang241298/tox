import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { ChangePasswordCard } from './change-password-card'

const refetch = vi.fn()
vi.mock('@/entities/session', () => ({
  useSession: () => ({
    user: { id: '1', name: 'Lan', email: 'lan@example.vn' },
    isPending: false,
    refetch,
  }),
}))
vi.mock('@/shared/api', () => ({
  authClient: { changePassword: vi.fn() },
}))

const change = vi.mocked(authClient.changePassword)
const ok = { data: { token: 't', user: {} }, error: null } as never
const fail = (status: number, code?: string, retryAfter?: number) =>
  ({ data: null, error: { status, code, retryAfter } }) as never

const CURRENT = 'mat khau hien tai'
const NEXT = 'mot cum tu moi rat dai'

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ChangePasswordCard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const currentField = () => screen.getByLabelText('Mật khẩu hiện tại')
const newField = () => screen.getByLabelText('Mật khẩu mới')
const submit = () => screen.getByRole('button', { name: 'Đổi mật khẩu' })

async function fill(user: ReturnType<typeof userEvent.setup>, next = NEXT) {
  await user.type(currentField(), CURRENT)
  await user.type(newField(), next)
}

beforeEach(() => {
  change.mockReset()
  refetch.mockReset().mockResolvedValue(undefined)
})

test('sends both passwords and always asks to revoke other sessions', async () => {
  change.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  await vi.waitFor(() =>
    expect(change).toHaveBeenCalledWith({
      currentPassword: CURRENT,
      newPassword: NEXT,
      revokeOtherSessions: true,
    }),
  )
})

test('two quick clicks send one request and show the pending label', async () => {
  change.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  const button = submit()
  fireEvent.click(button)
  fireEvent.click(button)
  const pending = await screen.findByRole('button', {
    name: 'Đang đổi mật khẩu…',
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(change).toHaveBeenCalledTimes(1)
  expect(pending).toBeDisabled()
})

test('INVALID_PASSWORD marks the current password field', async () => {
  change.mockResolvedValue(fail(400, 'INVALID_PASSWORD'))
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  expect(await screen.findByText('Mật khẩu hiện tại không đúng.')).toBeVisible()
  expect(currentField()).toHaveAttribute('aria-invalid', 'true')
})

test('PASSWORD_TOO_COMMON marks the new password field', async () => {
  change.mockResolvedValue(fail(400, 'PASSWORD_TOO_COMMON'))
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  expect(
    await screen.findByText(
      'Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết.',
    ),
  ).toBeVisible()
  expect(newField()).toHaveAttribute('aria-invalid', 'true')
})

test('CHANGE_PASSWORD_THROTTLED shows the wait time and a forgot password link', async () => {
  change.mockResolvedValue(fail(429, 'CHANGE_PASSWORD_THROTTLED', 600))
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(
    'Bạn nhập sai nhiều lần. Vui lòng thử lại sau 10 phút.',
  )
  expect(screen.getByRole('link', { name: 'Quên mật khẩu?' })).toHaveAttribute(
    'href',
    '/forgot-password',
  )
})

test('401 refreshes the session', async () => {
  change.mockResolvedValue(fail(401))
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  await vi.waitFor(() => expect(refetch).toHaveBeenCalled())
})

test('success clears the form and announces it', async () => {
  change.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
  )
  expect(currentField()).toHaveValue('')
  expect(newField()).toHaveValue('')
  expect(refetch).toHaveBeenCalled()
})

test('typing again hides the success message', async () => {
  change.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderCard()
  await fill(user)
  await user.click(submit())
  await screen.findByRole('status')
  await user.type(currentField(), 'a')
  expect(screen.queryByRole('status')).toBeNull()
})

test('same new and current password does not call the API', async () => {
  const user = userEvent.setup()
  renderCard()
  await user.type(currentField(), NEXT)
  await user.type(newField(), NEXT)
  await user.click(submit())
  expect(
    await screen.findByText('Mật khẩu mới phải khác mật khẩu hiện tại.'),
  ).toBeVisible()
  expect(change).not.toHaveBeenCalled()
})

test('the current password field is not autofilled', () => {
  const { container } = renderCard()
  // Không gợi ý tài khoản cho trình duyệt: không có ô username ẩn
  expect(container.querySelector('input[autocomplete="username"]')).toBeNull()
  expect(currentField()).toHaveAttribute('autocomplete', 'off')
  expect(currentField()).toHaveAttribute('data-1p-ignore')
  expect(currentField()).toHaveAttribute('data-lpignore', 'true')
  expect(currentField()).toHaveAttribute('data-bwignore')
  expect(newField()).toHaveAttribute('autocomplete', 'new-password')
})

test('the success message lands in a live region that exists before it', async () => {
  change.mockResolvedValue(ok)
  const user = userEvent.setup()
  const { container } = renderCard()
  const region = container.querySelector('[aria-live="polite"]')
  expect(region).toBeInTheDocument()
  expect(region).toBeEmptyDOMElement()
  await fill(user)
  await user.click(submit())
  await vi.waitFor(() =>
    expect(region).toHaveTextContent(
      'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
    ),
  )
})
