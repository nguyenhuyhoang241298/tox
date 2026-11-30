import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { VerifyEmailPage } from './verify-email-page'

vi.mock('@/entities/session', () => ({
  useSession: () => ({ user: null, isPending: false, refetch: vi.fn() }),
}))
vi.mock('@/shared/api', () => ({
  authClient: { $fetch: vi.fn(), sendVerificationEmail: vi.fn() },
}))

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <VerifyEmailPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

test('reads the token from the hash, passes it on and clears the hash', async () => {
  window.history.replaceState(null, '', '/verify-email#token=abc')
  vi.mocked(authClient.$fetch).mockResolvedValue({
    data: null,
    error: { status: 500 },
  })
  renderPage()
  expect(window.location.hash).toBe('')
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Mật khẩu bạn vừa đặt'), 'pw')
  await user.click(screen.getByRole('button', { name: 'Kích hoạt tài khoản' }))
  expect(authClient.$fetch).toHaveBeenCalledWith(
    '/verify-email-with-password',
    expect.objectContaining({ body: { token: 'abc', password: 'pw' } }),
  )
})

test('without a token shows the resend form', () => {
  window.history.replaceState(null, '', '/verify-email')
  renderPage()
  expect(screen.getByRole('heading', { name: 'Xác minh email' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Gửi lại link' })).toBeVisible()
})
