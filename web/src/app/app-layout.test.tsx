import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useSession } from '@/entities/session'
import { AppLayout } from './app-layout'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))
vi.mock('@/widgets/app-shell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => (
    <div>
      <button type="button">Mở/đóng thanh bên</button>
      {children}
    </div>
  ),
}))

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

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/tests']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/tests" element={<p>Kho đề</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

test('renders the shell for signed-in users', () => {
  mockSession({ name: 'Lan' })
  renderLayout()
  expect(
    screen.getByRole('button', { name: 'Mở/đóng thanh bên' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Kho đề')).toBeInTheDocument()
})

test('renders the page alone for visitors', () => {
  mockSession(null)
  renderLayout()
  expect(screen.queryByRole('button', { name: 'Mở/đóng thanh bên' })).toBeNull()
  expect(screen.getByText('Kho đề')).toBeInTheDocument()
})

test('renders nothing while the session is loading', () => {
  mockSession(null, true)
  const { container } = renderLayout()
  expect(container).toBeEmptyDOMElement()
})
