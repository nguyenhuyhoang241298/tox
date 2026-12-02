import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { RegisterPage } from './register-page'

vi.mock('@/shared/api', () => ({
  authClient: {
    signUp: { email: vi.fn() },
    signIn: { social: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}))
vi.mock('@/shared/lib/password-strength', () => ({
  estimatePasswordStrength: vi.fn(async () => ({
    score: 3,
    label: 'Khá mạnh',
  })),
}))

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('form state shows the "Tạo tài khoản" heading', () => {
  renderPage()
  const headings = screen.getAllByRole('heading', { level: 1 })
  expect(headings).toHaveLength(1)
  expect(headings[0]).toHaveTextContent('Tạo tài khoản')
})

test('after success there is one h1 and it has focus', async () => {
  vi.mocked(authClient.signUp.email).mockResolvedValue({
    data: {},
    error: null,
  } as never)
  const user = userEvent.setup()
  renderPage()
  await user.type(screen.getByLabelText('Họ và tên'), 'Lan Nguyễn')
  await user.type(screen.getByLabelText('Email'), 'lan@example.com')
  await user.type(screen.getByLabelText('Mật khẩu'), 'mật khẩu của tôi dài')
  // Chứng tỏ mock thanh đo độ mạnh có hiệu lực (không chạy zxcvbn thật)
  expect(await screen.findByText('Độ mạnh: Khá mạnh')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))

  await screen.findByText(/Đã gửi link kích hoạt tới/)
  const headings = screen.getAllByRole('heading', { level: 1 })
  expect(headings).toHaveLength(1)
  expect(headings[0]).toHaveTextContent('Kiểm tra email của bạn')
  await waitFor(() => expect(headings[0]).toHaveFocus())
})

test('Google button signs up and returns errors to /register', async () => {
  const social = vi.mocked(authClient.signIn.social)
  social.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderPage()
  await user.click(screen.getByRole('button', { name: 'Tiếp tục với Google' }))
  const { origin } = window.location
  expect(social).toHaveBeenCalledWith({
    provider: 'google',
    callbackURL: `${origin}/`,
    errorCallbackURL: `${origin}/register`,
  })
})
