import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { useSession, type UserRole } from '@/entities/session'
import { apiRequest } from '@/shared/api'
import { routes } from './router'

// Mock tận module gốc để cả useSessionExpiry (gọi useSession bên trong slice) cũng dùng bản giả
vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  authClient: { signOut: vi.fn() },
  apiRequest: vi.fn(),
}))

function mockRole(role: UserRole) {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: false,
      role,
    },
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

beforeEach(() => {
  vi.mocked(apiRequest).mockReset().mockResolvedValue([])
})

test('học viên ở /admin/exams bị chặn và không gọi API danh sách đề', async () => {
  mockRole('student')
  renderAt('/admin/exams')
  expect(
    await screen.findByRole('heading', {
      name: 'Bạn không có quyền vào trang này',
    }),
  ).toBeInTheDocument()
  expect(apiRequest).not.toHaveBeenCalled()
})

test('học viên ở đường dẫn /admin khác cũng bị chặn', async () => {
  mockRole('student')
  renderAt('/admin/khong-co')
  expect(
    await screen.findByRole('heading', {
      name: 'Bạn không có quyền vào trang này',
    }),
  ).toBeInTheDocument()
})

test('editor ở /admin hoặc đường dẫn lạ được đưa về danh sách đề', async () => {
  mockRole('editor')
  const router = renderAt('/admin/khong-co')
  expect(
    await screen.findByRole('heading', { name: 'Đề thi' }),
  ).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/admin/exams')
})
