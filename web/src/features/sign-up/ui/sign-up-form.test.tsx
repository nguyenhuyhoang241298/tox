import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { captchaFormContract } from '@/shared/lib/testing'
import { SignUpForm } from './sign-up-form'

vi.mock('@/shared/api', () => ({
  authClient: {
    signUp: { email: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}))
vi.mock('../lib/password-strength', () => ({
  estimatePasswordStrength: vi.fn(async () => ({
    score: 3,
    label: 'Khá mạnh',
  })),
}))

const signUp = vi.mocked(authClient.signUp.email)

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SignUpForm />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function fill(
  user: ReturnType<typeof userEvent.setup>,
  password = 'mật khẩu của tôi dài',
) {
  await user.type(screen.getByLabelText('Họ và tên'), 'Lan Nguyễn')
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.type(screen.getByLabelText('Mật khẩu'), password)
}

const submit = () => screen.getByRole('button', { name: 'Tạo tài khoản' })

beforeEach(() => {
  signUp.mockReset()
})

test('empty submit shows three errors and focuses the name field', async () => {
  const user = userEvent.setup()
  renderForm()
  await user.click(submit())
  expect(await screen.findByText('Vui lòng nhập họ và tên')).toBeVisible()
  expect(screen.getByText('Email không hợp lệ')).toBeVisible()
  expect(screen.getByText('Mật khẩu cần ít nhất 12 ký tự')).toBeVisible()
  expect(screen.getByLabelText('Họ và tên')).toHaveFocus()
  expect(signUp).not.toHaveBeenCalled()
})

test('accepts a 20-char passphrase and rejects 129 chars', async () => {
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.tab()
  expect(screen.queryByText(/Mật khẩu cần ít nhất/)).toBeNull()
  await user.clear(screen.getByLabelText('Mật khẩu'))
  await user.click(screen.getByLabelText('Mật khẩu'))
  await user.paste('á'.repeat(129))
  await user.tab()
  expect(await screen.findByText('Mật khẩu tối đa 128 ký tự')).toBeVisible()
})

test('accepts exactly 128 characters', async () => {
  const user = userEvent.setup()
  renderForm()
  await user.click(screen.getByLabelText('Mật khẩu'))
  await user.paste('á'.repeat(128))
  await user.tab()
  expect(screen.queryByText(/Mật khẩu (tối đa|cần ít nhất)/)).toBeNull()
  expect(screen.getByLabelText('Mật khẩu')).not.toHaveAttribute(
    'aria-invalid',
    'true',
  )
})

test('email with a trailing space is accepted and submitted trimmed', async () => {
  signUp.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderForm()
  await user.type(screen.getByLabelText('Họ và tên'), 'Lan Nguyễn')
  await user.type(screen.getByLabelText('Email'), 'lan@example.com ')
  await user.type(screen.getByLabelText('Mật khẩu'), 'mật khẩu của tôi dài')
  await user.click(submit())
  await waitFor(() =>
    expect(signUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'lan@example.com' }),
    ),
  )
})

test('success moves focus to the heading; "Đổi email khác" focuses email', async () => {
  signUp.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  const heading = await screen.findByRole('heading', {
    name: 'Kiểm tra email của bạn',
  })
  await waitFor(() => expect(heading).toHaveFocus())
  await user.click(screen.getByRole('button', { name: 'Đổi email khác' }))
  await waitFor(() => expect(screen.getByLabelText('Email')).toHaveFocus())
  expect(screen.getByLabelText('Email')).toHaveValue('lan@example.com')
})

test('valid submit calls signUp and shows the sent screen', async () => {
  signUp.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  await waitFor(() =>
    expect(signUp).toHaveBeenCalledWith({
      name: 'Lan Nguyễn',
      email: 'lan@example.com',
      password: 'mật khẩu của tôi dài',
      callbackURL: '/',
      fetchOptions: {
        headers: { 'x-captcha-response': 'test-captcha-token-1' },
      },
    }),
  )
  expect(await screen.findByText(/Đã gửi link kích hoạt tới/)).toBeVisible()
  expect(screen.getByText('lan@example.com')).toBeVisible()
})

test('password policy error from server appears under the password field', async () => {
  signUp.mockResolvedValue({
    data: null,
    error: { code: 'PASSWORD_TOO_COMMON', status: 400 },
  } as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  expect(
    await screen.findByText(
      'Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết.',
    ),
  ).toBeVisible()
  expect(screen.getByLabelText('Mật khẩu')).toHaveValue('mật khẩu của tôi dài')
})

test('network failure shows a form-level alert and keeps values', async () => {
  signUp.mockRejectedValue(new TypeError('Failed to fetch'))
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  expect(
    await screen.findByText('Không tạo được tài khoản. Vui lòng thử lại.'),
  ).toBeVisible()
  expect(screen.getByLabelText('Họ và tên')).toHaveValue('Lan Nguyễn')
  expect(screen.getByLabelText('Email')).toHaveValue('lan@example.com')
  expect(submit()).toBeEnabled()
})

test('rate limit shows the throttle message', async () => {
  signUp.mockResolvedValue({ data: null, error: { status: 429 } } as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  expect(
    await screen.findByText('Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'),
  ).toBeVisible()
})

test('resend disables the button and "Đổi email khác" returns to the form', async () => {
  signUp.mockResolvedValue({ data: {}, error: null } as never)
  vi.mocked(authClient.sendVerificationEmail).mockResolvedValue({
    data: {},
    error: null,
  } as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  await user.click(await screen.findByRole('button', { name: 'Gửi lại email' }))
  expect(authClient.sendVerificationEmail).toHaveBeenCalledWith({
    email: 'lan@example.com',
    callbackURL: '/',
  })
  expect(await screen.findByText('Đã gửi lại.')).toBeVisible()
  expect(screen.getByRole('button', { name: /Gửi lại email/ })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Đổi email khác' }))
  expect(screen.getByLabelText('Họ và tên')).toBeVisible()
})

async function reachSuccess(user: ReturnType<typeof userEvent.setup>) {
  signUp.mockResolvedValue({ data: {}, error: null } as never)
  renderForm()
  await fill(user)
  await user.click(submit())
  return screen.findByRole('button', { name: 'Gửi lại email' })
}

test('resend rate limit shows the throttle message and does not lock the button', async () => {
  vi.mocked(authClient.sendVerificationEmail).mockResolvedValue({
    data: null,
    error: { status: 429 },
  } as never)
  const user = userEvent.setup()
  await user.click(await reachSuccess(user))
  expect(
    await screen.findByText('Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'),
  ).toBeVisible()
  expect(screen.queryByText('Đã gửi lại.')).toBeNull()
  expect(screen.getByRole('button', { name: 'Gửi lại email' })).toBeEnabled()
})

test('resend network failure shows a generic error', async () => {
  vi.mocked(authClient.sendVerificationEmail).mockRejectedValue(
    new TypeError('Failed to fetch'),
  )
  const user = userEvent.setup()
  await user.click(await reachSuccess(user))
  expect(
    await screen.findByText('Không gửi lại được. Vui lòng thử lại.'),
  ).toBeVisible()
  expect(screen.queryByText('Đã gửi lại.')).toBeNull()
  expect(screen.getByRole('button', { name: 'Gửi lại email' })).toBeEnabled()
})

test('a fast double submit calls the server once', async () => {
  signUp.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  // Hai lần bấm liền nhau, không chờ render: lúc này form còn đang kiểm tra dữ liệu (bất đồng bộ)
  const button = submit()
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByRole('button', { name: 'Đang tạo tài khoản…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(signUp).toHaveBeenCalledTimes(1)
  expect(
    screen.getByRole('button', { name: 'Đang tạo tài khoản…' }),
  ).toBeDisabled()
})

captchaFormContract({
  render: renderForm,
  fill: (user) => fill(user),
  submitLabel: 'Tạo tài khoản',
  api: signUp,
  ok: { data: {}, error: null },
  fail: (status, code) => ({ data: null, error: { status, code } }),
})
