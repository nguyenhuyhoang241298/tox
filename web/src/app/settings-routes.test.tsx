import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { useSession } from '@/entities/session'
import { routes } from './router'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', () => ({
  authClient: { changePassword: vi.fn(), signOut: vi.fn() },
}))

function mockSession(signedIn: boolean) {
  vi.mocked(useSession).mockReturnValue({
    user: signedIn
      ? {
          id: '1',
          name: 'Lan',
          email: 'lan@example.vn',
          aiChatEnabled: true,
          role: 'student',
        }
      : null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending: false,
    refetch: vi.fn(),
  })
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return router
}

test('/settings redirects to the security section', async () => {
  mockSession(true)
  const router = renderAt('/settings')
  expect(
    await screen.findByRole('heading', { level: 2, name: 'Bảo mật' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/settings/security')
})

test('visitors are sent to login with redirectTo', async () => {
  mockSession(false)
  const router = renderAt('/settings/security')
  await vi.waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(router.state.location.search).toBe(
    '?redirectTo=%2Fsettings%2Fsecurity',
  )
  expect(screen.queryByRole('button', { name: 'Đổi mật khẩu' })).toBeNull()
})

test('signed-in users see the change password block inside the app shell', async () => {
  mockSession(true)
  renderAt('/settings/security')
  expect(
    await screen.findByRole('button', { name: 'Đổi mật khẩu' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Mở/đóng thanh bên' }),
  ).toBeInTheDocument()
})

test('/settings/ai shows the AI assistant section and the menu lists it', async () => {
  mockSession(true)
  renderAt('/settings/ai')
  expect(
    await screen.findByRole('heading', { level: 2, name: 'Trợ lý AI' }),
  ).toBeInTheDocument()
  expect(
    screen.getAllByRole('link', { name: /Trợ lý AI/ }).length,
  ).toBeGreaterThan(0)
})
