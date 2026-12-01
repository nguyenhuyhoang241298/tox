import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { authClient } from '@/shared/api'
import { ResetPasswordPage } from './reset-password-page'

vi.mock('@/entities/session', () => ({
  useSession: () => ({
    user: { id: 'u1', name: 'Lan', email: 'lan@example.com' },
    isPending: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/shared/api', () => ({
  authClient: { resetPassword: vi.fn() },
}))

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

test('reads the token from the hash, passes it on and clears the hash', async () => {
  window.history.replaceState(null, '', '/reset-password#token=abc')
  vi.mocked(authClient.resetPassword).mockResolvedValue({
    data: null,
    error: { status: 500 },
  } as never)
  renderPage()
  expect(window.location.hash).toBe('')
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Mật khẩu mới'), 'mot cum tu dai khac')
  await user.click(screen.getByRole('button', { name: 'Đặt mật khẩu mới' }))
  expect(authClient.resetPassword).toHaveBeenCalledWith({
    token: 'abc',
    newPassword: 'mot cum tu dai khac',
  })
})

test('without a token shows an invalid link and a new link button', () => {
  window.history.replaceState(null, '', '/reset-password')
  renderPage()
  expect(screen.getByText('Link không hợp lệ.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Xin link mới' })).toHaveAttribute(
    'href',
    '/forgot-password',
  )
})

test('a signed-in user still sees the form', () => {
  window.history.replaceState(null, '', '/reset-password#token=abc')
  renderPage()
  expect(screen.getByLabelText('Mật khẩu mới')).toBeVisible()
})
