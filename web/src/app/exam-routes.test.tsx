import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { useSession } from '@/entities/session'
import { routes } from './router'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))

test.each([
  '/tests',
  '/tests/e1',
  '/attempts/a1',
  '/attempts/a1/result',
  '/attempts/a1/review',
  '/history',
])('khách mở %s thì đi qua trang đăng nhập rồi quay lại', async (path) => {
  vi.mocked(useSession).mockReturnValue({
    user: null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending: false,
    refetch: vi.fn(),
  })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await vi.waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(router.state.location.search).toBe(
    `?redirectTo=${encodeURIComponent(path)}`,
  )
})
