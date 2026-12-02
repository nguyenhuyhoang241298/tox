import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { captchaFormContract } from '@/shared/lib/testing'
import { SignInForm } from './sign-in-form'

vi.mock('@/shared/api', () => ({
  authClient: {
    signIn: { email: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}))

const signIn = vi.mocked(authClient.signIn.email)
const resend = vi.mocked(authClient.sendVerificationEmail)
const ok = { data: {}, error: null } as never
const fail = (
  status: number,
  code?: string,
  extra: { retryAfter?: number } = {},
) => ({ data: null, error: { status, code, ...extra } }) as never

function renderForm(onSignedIn = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SignInForm onSignedIn={onSignedIn} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { onSignedIn }
}

async function fill(
  user: ReturnType<typeof userEvent.setup>,
  email = 'lan@example.com',
  password = 'bất kỳ',
) {
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Mật khẩu'), password)
}

const submit = () => screen.getByRole('button', { name: 'Đăng nhập' })

beforeEach(() => {
  signIn.mockReset()
  resend.mockReset()
})

test('empty submit shows field errors and does not call the server', async () => {
  const user = userEvent.setup()
  renderForm()
  await user.click(submit())
  expect(await screen.findByText('Email không hợp lệ')).toBeVisible()
  expect(screen.getByText('Vui lòng nhập mật khẩu')).toBeVisible()
  expect(signIn).not.toHaveBeenCalled()
})

test('sends trimmed email and calls onSignedIn on success', async () => {
  signIn.mockResolvedValue(ok)
  const user = userEvent.setup()
  const { onSignedIn } = renderForm()
  await fill(user, '  lan@example.com ')
  await user.click(submit())
  await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
  expect(signIn).toHaveBeenCalledWith({
    email: 'lan@example.com',
    password: 'bất kỳ',
    rememberMe: true,
    fetchOptions: { headers: { 'x-captcha-response': 'test-captcha-token-1' } },
  })
})

test('wrong credentials show one generic alert, not attached to a field', async () => {
  signIn.mockResolvedValue(fail(401, 'INVALID_EMAIL_OR_PASSWORD'))
  const user = userEvent.setup()
  const { onSignedIn } = renderForm()
  await fill(user)
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Email hoặc mật khẩu không đúng.',
  )
  expect(screen.getByLabelText('Email')).toHaveAttribute(
    'aria-invalid',
    'false',
  )
  expect(screen.getByLabelText('Mật khẩu')).toHaveAttribute(
    'aria-invalid',
    'false',
  )
  expect(onSignedIn).not.toHaveBeenCalled()
})

test('429 shows the rate-limit message', async () => {
  signIn.mockResolvedValue(fail(429))
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
})

test('unverified shows the notice and resends to the typed email', async () => {
  signIn.mockResolvedValue(fail(403, 'EMAIL_NOT_VERIFIED'))
  resend.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderForm()
  await fill(user, ' lan@example.com')
  await user.click(submit())
  expect(await screen.findByText('Email chưa được xác minh')).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(
    screen.getByRole('button', { name: 'Gửi lại link xác minh' }),
  )
  expect(
    await screen.findByText('Đã gửi link mới, kiểm tra hộp thư của bạn.'),
  ).toBeVisible()
  expect(resend).toHaveBeenCalledWith({
    email: 'lan@example.com',
    callbackURL: '/',
  })
})

test('ACCOUNT_LOCKED shows the lock message with a reset-password link', async () => {
  signIn.mockResolvedValue(fail(429, 'ACCOUNT_LOCKED', { retryAfter: 900 }))
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(
    'Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Thử lại sau 15 phút hoặc đặt lại mật khẩu.',
  )
  expect(
    within(alert).getByRole('link', { name: 'Đặt lại mật khẩu' }),
  ).toHaveAttribute('href', '/forgot-password')
})

test('SIGN_IN_THROTTLED shows the wait message', async () => {
  signIn.mockResolvedValue(fail(429, 'SIGN_IN_THROTTLED', { retryAfter: 4 }))
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(
    'Bạn nhập sai nhiều lần. Vui lòng chờ 4 giây rồi thử lại.',
  )
  expect(within(alert).queryByRole('link')).toBeNull()
})

test('resend 429 shows the rate-limit message and the button is disabled while sending', async () => {
  signIn.mockResolvedValue(fail(403, 'EMAIL_NOT_VERIFIED'))
  let finish: (v: unknown) => void = () => {}
  resend.mockReturnValue(new Promise((r) => (finish = r)) as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  const button = await screen.findByRole('button', {
    name: 'Gửi lại link xác minh',
  })
  await user.click(button)
  expect(button).toBeDisabled()
  finish({ data: null, error: { status: 429 } })
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
  expect(button).toBeEnabled()
})

test('submitting again hides the old notice and alert', async () => {
  signIn.mockResolvedValueOnce(fail(403, 'EMAIL_NOT_VERIFIED'))
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  await user.click(submit())
  expect(await screen.findByText('Email chưa được xác minh')).toBeVisible()

  let finish: (v: unknown) => void = () => {}
  signIn.mockReturnValueOnce(new Promise((r) => (finish = r)) as never)
  await user.clear(screen.getByLabelText('Email'))
  await user.type(screen.getByLabelText('Email'), 'khac@example.com')
  await user.click(submit())
  expect(screen.queryByText('Email chưa được xác minh')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  finish(fail(401, 'INVALID_EMAIL_OR_PASSWORD'))
  expect(await screen.findByRole('alert')).toBeVisible()
  expect(screen.queryByText('Email chưa được xác minh')).toBeNull()
})

test('inputs carry autocomplete hints for password managers and passkeys', () => {
  renderForm()
  expect(screen.getByLabelText('Email')).toHaveAttribute(
    'autocomplete',
    'username webauthn',
  )
  expect(screen.getByLabelText('Mật khẩu')).toHaveAttribute(
    'autocomplete',
    'current-password',
  )
})

test('a failure after signing in shows the network message instead of failing silently', async () => {
  signIn.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderForm(vi.fn().mockRejectedValue(new Error('navigate failed')))
  await fill(user)
  await user.click(submit())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không kết nối được. Vui lòng thử lại.',
  )
})

test('a fast double submit calls the server once', async () => {
  signIn.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderForm()
  await fill(user)
  // Hai lần bấm liền nhau, không chờ render: lúc này form còn đang kiểm tra dữ liệu (bất đồng bộ)
  const button = submit()
  fireEvent.click(button)
  fireEvent.click(button)
  await screen.findByRole('button', { name: 'Đang đăng nhập…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(signIn).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Đang đăng nhập…' })).toBeDisabled()
})

test('has a link to the forgot-password page', () => {
  renderForm()
  expect(screen.getByRole('link', { name: 'Quên mật khẩu?' })).toHaveAttribute(
    'href',
    '/forgot-password',
  )
})

captchaFormContract({
  render: renderForm,
  fill: (user) => fill(user),
  submitLabel: 'Đăng nhập',
  api: signIn,
  ok,
  fail: (status, code) => fail(status, code),
})
