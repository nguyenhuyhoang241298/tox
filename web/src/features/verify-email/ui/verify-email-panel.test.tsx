import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { authClient } from '@/shared/api'
import { VerifyEmailPanel } from './verify-email-panel'

const refetch = vi.fn()
vi.mock('@/entities/session', () => ({
  useSession: () => ({ user: null, isPending: false, refetch }),
}))
vi.mock('@/shared/api', () => ({
  authClient: { $fetch: vi.fn(), sendVerificationEmail: vi.fn() },
}))

const $fetch = vi.mocked(authClient.$fetch)
const resend = vi.mocked(authClient.sendVerificationEmail)

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/verify-email']}>
        <Routes>
          <Route path="/" element={<p>Trang chủ</p>} />
          <Route
            path="/verify-email"
            element={<VerifyEmailPanel token="t" />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function submit(password = 'mật khẩu của tôi dài') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Mật khẩu bạn vừa đặt'), password)
  await user.click(screen.getByRole('button', { name: 'Kích hoạt tài khoản' }))
  return user
}

beforeEach(() => {
  $fetch.mockReset()
  resend.mockReset()
  refetch.mockReset()
})

test('correct password posts token+password, refetches session, goes home', async () => {
  $fetch.mockResolvedValue({ data: { alreadyVerified: false }, error: null })
  renderPanel()
  await submit()
  expect(await screen.findByText('Trang chủ')).toBeVisible()
  expect($fetch).toHaveBeenCalledWith('/verify-email-with-password', {
    method: 'POST',
    body: { token: 't', password: 'mật khẩu của tôi dài' },
  })
  expect(refetch).toHaveBeenCalled()
})

test('already verified shows a message and a home button', async () => {
  $fetch.mockResolvedValue({ data: { alreadyVerified: true }, error: null })
  renderPanel()
  await submit()
  expect(
    await screen.findByText('Email của bạn đã được xác minh.'),
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toBeVisible()
  expect(refetch).not.toHaveBeenCalled()
})

test('INVALID_PASSWORD shows the error on the field', async () => {
  $fetch.mockResolvedValue({
    data: null,
    error: { code: 'INVALID_PASSWORD', status: 400 },
  })
  renderPanel()
  await submit()
  expect(await screen.findByText(/Mật khẩu không đúng/)).toBeVisible()
  expect(screen.getByLabelText('Mật khẩu bạn vừa đặt')).toBeInvalid()
})

test('TOKEN_EXPIRED shows the resend form and resend gives the generic message', async () => {
  $fetch.mockResolvedValue({
    data: null,
    error: { code: 'TOKEN_EXPIRED', status: 400 },
  })
  resend.mockResolvedValue({ data: { status: true }, error: null } as never)
  renderPanel()
  const user = await submit()
  expect(
    await screen.findByText('Link đã hết hạn hoặc không hợp lệ.'),
  ).toBeVisible()
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.click(screen.getByRole('button', { name: 'Gửi lại link' }))
  expect(
    await screen.findByText(
      'Nếu email này có tài khoản chưa xác minh, chúng tôi đã gửi link mới.',
    ),
  ).toBeVisible()
  expect(resend).toHaveBeenCalledWith({
    email: 'lan@example.com',
    callbackURL: '/',
  })
})

test('429 shows the rate-limit alert and keeps the password', async () => {
  $fetch.mockResolvedValue({ data: null, error: { status: 429 } })
  renderPanel()
  await submit('abc')
  expect(
    await screen.findByText('Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'),
  ).toBeVisible()
  expect(screen.getByLabelText('Mật khẩu bạn vừa đặt')).toHaveValue('abc')
})

test('resend failure shows an alert', async () => {
  $fetch.mockResolvedValue({
    data: null,
    error: { code: 'INVALID_TOKEN', status: 400 },
  })
  resend.mockResolvedValue({ data: null, error: { status: 500 } } as never)
  renderPanel()
  const user = await submit()
  await screen.findByText('Link đã hết hạn hoặc không hợp lệ.')
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.click(screen.getByRole('button', { name: 'Gửi lại link' }))
  expect(
    await screen.findByText('Không gửi lại được. Vui lòng thử lại.'),
  ).toBeVisible()
})
