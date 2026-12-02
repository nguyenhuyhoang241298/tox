import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { captchaFormContract } from '@/shared/lib/testing'
import { ForgotPasswordForm } from './forgot-password-form'

vi.mock('@/shared/api', () => ({
  authClient: { requestPasswordReset: vi.fn() },
}))

const request = vi.mocked(authClient.requestPasswordReset)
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
        <ForgotPasswordForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const submit = () => screen.getByRole('button', { name: 'Gửi link đặt lại' })

beforeEach(() => {
  request.mockReset()
})

test('sends the trimmed email and shows the generic message', async () => {
  request.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Email'), ' lan@example.com ')
  await user.click(submit())
  expect(
    await screen.findByText(
      'Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật khẩu. Link hết hạn sau 30 phút.',
    ),
  ).toBeVisible()
  expect(request).toHaveBeenCalledWith({
    email: 'lan@example.com',
    fetchOptions: { headers: { 'x-captcha-response': 'test-captcha-token-1' } },
  })
  expect(
    screen.getByRole('link', { name: 'Quay lại đăng nhập' }),
  ).toHaveAttribute('href', '/login')
  // Đưa focus về tiêu đề của màn hình mới
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
})

test('invalid email does not call the API', async () => {
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Email'), 'khong-phai-email')
  await user.click(submit())
  expect(await screen.findByText('Email không hợp lệ')).toBeVisible()
  expect(request).not.toHaveBeenCalled()
})

test('429 shows the rate-limit message', async () => {
  request.mockResolvedValue(fail(429))
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
})

test('other errors show a generic message and allow retrying', async () => {
  request.mockResolvedValueOnce(fail(500))
  request.mockResolvedValueOnce(ok)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không gửi được link đặt lại. Vui lòng thử lại.',
  )
  expect(submit()).toBeEnabled()
  await user.click(submit())
  expect(
    await screen.findByText(/Nếu email này có tài khoản TOX/),
  ).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
})

test('a fast double click sends one request', async () => {
  request.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  const button = submit()
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByRole('button', { name: 'Đang gửi…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(request).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Đang gửi…' })).toBeDisabled()
})

captchaFormContract({
  render: renderForm,
  fill: async (user) => {
    await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  },
  submitLabel: 'Gửi link đặt lại',
  api: request,
  ok,
  fail: fail,
})
