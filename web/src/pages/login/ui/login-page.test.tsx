import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useSession } from '@/entities/session'
import { LoginPage } from './login-page'

vi.mock('@/entities/session')
vi.mock('@/features/sign-in', () => ({
  SignInForm: ({
    header,
    aboveForm,
    onSignedIn,
  }: {
    header?: React.ReactNode
    aboveForm?: React.ReactNode
    onSignedIn: () => void
  }) => (
    <>
      {header}
      {aboveForm}
      <button onClick={onSignedIn}>giả lập đăng nhập</button>
    </>
  ),
}))
vi.mock('@/features/google-sign-in', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/google-sign-in')>()),
  GoogleSignInButton: ({ redirectTo }: { redirectTo?: string }) => (
    <button>nút Google {redirectTo}</button>
  ),
}))

const refetch = vi.fn()

beforeEach(() => {
  refetch.mockReset()
  vi.mocked(useSession).mockReturnValue({
    user: null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending: false,
    refetch,
  })
})

function Where() {
  return <p>ở {useLocation().pathname}</p>
}

function Search() {
  return <p data-testid="search">{useLocation().search}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/login"
          element={
            <>
              <LoginPage />
              <Search />
            </>
          }
        />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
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

test('has the Google button', () => {
  renderAt('/login')
  expect(screen.getByRole('button', { name: /nút Google/ })).toBeInTheDocument()
})

test('shows no alert without an error in the URL', () => {
  renderAt('/login')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a Google callback error shows its message', () => {
  renderAt('/login?error=account_not_linked')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu.',
  )
})

test('an unknown error shows the generic message, never error_description', () => {
  renderAt(
    '/login?error=state_mismatch&error_description=Bi%E1%BB%87t%20l%E1%BB%97i',
  )
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent(
    'Không đăng nhập được bằng Google. Vui lòng thử lại.',
  )
  expect(alert).not.toHaveTextContent('Biệt lỗi')
})

test('removes the error from the URL but keeps redirectTo', async () => {
  renderAt(
    '/login?error=access_denied&error_description=x&redirectTo=%2Fhistory',
  )
  await waitFor(() =>
    expect(screen.getByTestId('search')).toHaveTextContent(
      '?redirectTo=%2Fhistory',
    ),
  )
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Bạn đã hủy đăng nhập bằng Google.',
  )
})

test('passes a safe redirectTo to the Google button', () => {
  renderAt('/login?redirectTo=%2Fhistory')
  expect(
    screen.getByRole('button', { name: 'nút Google /history' }),
  ).toBeInTheDocument()
})

test('an outside redirectTo reaches the Google button as "/"', () => {
  renderAt('/login?redirectTo=%2F%2Fevil.com')
  expect(
    screen.getByRole('button', { name: 'nút Google /' }),
  ).toBeInTheDocument()
})
