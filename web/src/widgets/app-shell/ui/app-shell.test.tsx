import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession } from '@/entities/session'
import { authClient } from '@/shared/api'
import { useIsMobile } from '@/shared/lib'
import { anthropicTextResponse } from '@/shared/lib/testing'
import { AppShell } from './app-shell'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  authClient: { signOut: vi.fn() },
}))
vi.mock('@/shared/lib', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/lib')>()),
  useIsMobile: vi.fn(() => false),
}))

const refetch = vi.fn()
const signOut = vi.mocked(authClient.signOut)

beforeEach(() => {
  refetch.mockReset().mockResolvedValue(undefined)
  signOut.mockReset()
  vi.mocked(useIsMobile).mockReturnValue(false)
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: true,
      role: 'student',
    },
    sessionId: 'session-1',
    sessionCreatedAt: new Date('2026-12-03T00:00:00Z'),
    isPending: false,
    refetch,
  })
})

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell>
          <main>nội dung trang</main>
        </AppShell>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test("shows the user's name and email", () => {
  renderAt('/')
  expect(screen.getByText('Lan')).toBeInTheDocument()
  expect(screen.getByText('lan@example.vn')).toBeInTheDocument()
  expect(screen.getByText('nội dung trang')).toBeInTheDocument()
})

test('marks the current section with aria-current', () => {
  renderAt('/settings/security')
  expect(screen.getByRole('link', { name: 'Cài đặt' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute(
    'aria-current',
  )
})

test('home is only active on /', () => {
  renderAt('/tests')
  expect(screen.getByRole('link', { name: 'Trang chủ' })).not.toHaveAttribute(
    'aria-current',
  )
  expect(screen.getByRole('link', { name: 'Kho đề' })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('lists the main sections in order', () => {
  renderAt('/')
  const names = [
    'Trang chủ',
    'Kho đề',
    'Luyện theo Part',
    'Mini test',
    'Lịch sử làm bài',
    'Cài đặt',
  ]
  const hrefs = [
    '/',
    '/tests',
    '/practice',
    '/mini-test',
    '/history',
    '/settings',
  ]
  names.forEach((name, i) =>
    expect(screen.getByRole('link', { name })).toHaveAttribute(
      'href',
      hrefs[i],
    ),
  )
})

test('two quick clicks on Đăng xuất sign out once', async () => {
  signOut.mockReturnValue(new Promise(() => {}))
  renderAt('/')
  const button = screen.getByRole('button', { name: 'Đăng xuất' })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(
    await screen.findByRole('button', { name: 'Đang đăng xuất…' }),
  ).toBeDisabled()
  expect(signOut).toHaveBeenCalledTimes(1)
})

test('refreshes the session after signing out', async () => {
  signOut.mockResolvedValue({ data: { success: true }, error: null } as never)
  renderAt('/')
  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
  await vi.waitFor(() => expect(refetch).toHaveBeenCalled())
})

test('closes the mobile drawer after choosing an item', async () => {
  vi.mocked(useIsMobile).mockReturnValue(true)
  renderAt('/')
  fireEvent.click(screen.getByRole('button', { name: 'Mở/đóng thanh bên' }))
  const drawer = await screen.findByRole('dialog', { name: 'Menu' })
  fireEvent.click(within(drawer).getByRole('link', { name: 'Kho đề' }))
  await vi.waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
  )
})

test('remembers a collapsed sidebar from the cookie', () => {
  document.cookie = 'sidebar_state=false; path=/'
  try {
    const { container } = renderAt('/')
    expect(
      container.querySelector('[data-slot="sidebar"][data-state]'),
    ).toHaveAttribute('data-state', 'collapsed')
  } finally {
    document.cookie = 'sidebar_state=; path=/; max-age=0'
  }
})

test('the logo in the mobile drawer closes it', async () => {
  vi.mocked(useIsMobile).mockReturnValue(true)
  renderAt('/tests')
  fireEvent.click(screen.getByRole('button', { name: 'Mở/đóng thanh bên' }))
  const drawer = await screen.findByRole('dialog', { name: 'Menu' })
  fireEvent.click(
    within(drawer).getByRole('link', { name: 'TOX, về trang chủ' }),
  )
  await vi.waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull(),
  )
})

test('menu items are at least 8px apart', () => {
  renderAt('/')
  const menu = screen.getByRole('link', { name: 'Kho đề' }).closest('ul')
  expect(menu).toHaveClass('gap-2')
})

test('the top bar clears the notch', () => {
  renderAt('/')
  const bar = screen
    .getByRole('button', { name: 'Mở/đóng thanh bên' })
    .closest('header')
  expect(bar?.className).toContain('safe-area-inset-top')
})

function mockUser(id: string, aiChatEnabled: boolean) {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id,
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled,
      role: 'student',
    },
    sessionId: 'session-1',
    sessionCreatedAt: new Date('2026-12-03T00:00:00Z'),
    isPending: false,
    refetch,
  })
}

test('shows the AI chat bubble when aiChatEnabled is true', () => {
  renderAt('/')
  expect(
    screen.getByRole('button', { name: 'Mở trợ lý AI' }),
  ).toBeInTheDocument()
})

test('hides the AI chat bubble when aiChatEnabled is false', () => {
  mockUser('1', false)
  renderAt('/')
  expect(screen.queryByRole('button', { name: 'Mở trợ lý AI' })).toBeNull()
})

test('a different user does not see the previous user chat', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => anthropicTextResponse('Chào bạn!')),
  )
  try {
    const client = new QueryClient()
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/']}>
          <AppShell>
            <main>nội dung trang</main>
          </AppShell>
        </MemoryRouter>
      </QueryClientProvider>
    )
    const view = render(tree())
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý AI' }))
    const box = screen.getByPlaceholderText('Hỏi về tiếng Anh hoặc TOEIC…')
    fireEvent.change(box, { target: { value: 'bí mật của Lan' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await vi.waitFor(() =>
      expect(screen.getByTestId('ai-chat-announcer')).toHaveTextContent(
        'Chào bạn!',
      ),
    )
    expect(screen.getByText('bí mật của Lan')).toBeInTheDocument()

    mockUser('2', true)
    view.rerender(tree())
    fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý AI' }))
    expect(screen.queryByText('bí mật của Lan')).toBeNull()
    expect(screen.queryByText('Chào bạn!')).toBeNull()
    expect(screen.getByTestId('ai-chat-announcer')).toBeEmptyDOMElement()
  } finally {
    vi.unstubAllGlobals()
  }
})

function mockRole(role: 'student' | 'editor' | 'reviewer' | 'admin') {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: false,
      role,
    },
    sessionId: 'session-1',
    sessionCreatedAt: new Date('2026-12-03T00:00:00Z'),
    isPending: false,
    refetch,
  })
}

test('learners do not see the admin menu', () => {
  mockRole('student')
  renderAt('/')
  expect(screen.queryByText('Quản trị')).toBeNull()
  expect(screen.queryByRole('link', { name: 'Đề thi' })).toBeNull()
})

test.each(['editor', 'reviewer', 'admin'] as const)(
  '%s sees Quản trị › Đề thi',
  (role) => {
    mockRole(role)
    renderAt('/admin/exams')
    expect(screen.getByText('Quản trị')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đề thi' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  },
)
