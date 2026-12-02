import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useSession } from '@/entities/session'
import { authClient } from '@/shared/api'
import { LoginPage } from './login-page'

vi.mock('@/entities/session')
vi.mock('@/shared/api', () => ({
  authClient: { signIn: { social: vi.fn() } },
}))
vi.mock('@/features/sign-in', () => ({
  SignInForm: ({
    header,
    onSignedIn,
  }: {
    header?: React.ReactNode
    onSignedIn: () => void
  }) => (
    <>
      {header}
      <button onClick={onSignedIn}>giả lập đăng nhập</button>
    </>
  ),
}))

const refetch = vi.fn()

beforeEach(() => {
  refetch.mockReset()
  vi.mocked(useSession).mockReturnValue({
    user: null,
    isPending: false,
    refetch,
  })
})

function Where() {
  return <p>ở {useLocation().pathname}</p>
}

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('has the page heading', () => {
  renderAt('/login')
  expect(
    screen.getByRole('heading', { level: 1, name: 'Đăng nhập' }),
  ).toBeInTheDocument()
})

test('goes to redirectTo after signing in and refreshes the session', async () => {
  const user = userEvent.setup()
  renderAt('/login?redirectTo=%2Fhistory')
  await user.click(screen.getByRole('button', { name: 'giả lập đăng nhập' }))
  expect(await screen.findByText('ở /history')).toBeInTheDocument()
  expect(refetch).toHaveBeenCalledTimes(1)
})

test('ignores an outside redirectTo and goes home', async () => {
  const user = userEvent.setup()
  renderAt('/login?redirectTo=%2F%2Fevil.com')
  await user.click(screen.getByRole('button', { name: 'giả lập đăng nhập' }))
  expect(await screen.findByText('ở /')).toBeInTheDocument()
})

describe('Google sign-in', () => {
  const social = vi.mocked(authClient.signIn.social)
  const origin = window.location.origin

  beforeEach(() => {
    social.mockReset()
    social.mockResolvedValue({ data: {}, error: null } as never)
  })

  test('returns to redirectTo on success and to /login keeping redirectTo on error', async () => {
    const user = userEvent.setup()
    renderAt('/login?redirectTo=%2Fhistory')
    await user.click(
      screen.getByRole('button', { name: 'Tiếp tục với Google' }),
    )
    expect(social).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: `${origin}/history`,
      errorCallbackURL: `${origin}/login?redirectTo=%2Fhistory`,
    })
  })

  test('an outside redirectTo is not passed to Google', async () => {
    const user = userEvent.setup()
    renderAt('/login?redirectTo=https%3A%2F%2Fevil.com')
    await user.click(
      screen.getByRole('button', { name: 'Tiếp tục với Google' }),
    )
    expect(social).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: `${origin}/`,
      errorCallbackURL: `${origin}/login`,
    })
  })

  test('shows the callback error sent back by the server', () => {
    renderAt('/login?error=account_not_linked')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Email này đã có tài khoản TOX.',
    )
  })
})
