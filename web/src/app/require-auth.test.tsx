import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useSession } from '@/entities/session'
import { RequireAuth } from './require-auth'

vi.mock('@/entities/session')

function mockSession(user: { name: string } | null, isPending = false) {
  vi.mocked(useSession).mockReturnValue({
    user: user
      ? {
          id: '1',
          email: 'a@b.vn',
          aiChatEnabled: true,
          role: 'student' as const,
          ...user,
        }
      : null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending,
    refetch: vi.fn(),
  })
}

function LoginProbe() {
  const { pathname, search } = useLocation()
  return <p>{`${pathname}${search}`}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/history"
          element={
            <RequireAuth>
              <p>Trang riêng</p>
            </RequireAuth>
          }
        />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('renders nothing while the session is loading', () => {
  mockSession(null, true)
  const { container } = renderAt('/history')
  expect(container).toBeEmptyDOMElement()
})

test('sends visitors to /login with the page to come back to', () => {
  mockSession(null)
  renderAt('/history?x=1')
  expect(
    screen.getByText('/login?redirectTo=%2Fhistory%3Fx%3D1'),
  ).toBeInTheDocument()
})

test('renders the page for signed-in users', () => {
  mockSession({ name: 'Lan' })
  renderAt('/history')
  expect(screen.getByText('Trang riêng')).toBeInTheDocument()
})
