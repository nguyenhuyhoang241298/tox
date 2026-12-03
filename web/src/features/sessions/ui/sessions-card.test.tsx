import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { authClient } from '@/shared/api'
import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import { SessionsCard } from './sessions-card'

const session = vi.hoisted(() => ({ sessionId: 'current' as string | null }))
vi.mock('@/entities/session', () => ({
  useSession: () => ({
    user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
    sessionId: session.sessionId,
    isPending: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/shared/api', () => ({
  authClient: {
    listSessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeOtherSessions: vi.fn(),
  },
}))

const list = vi.mocked(authClient.listSessions)
const revoke = vi.mocked(authClient.revokeSession)
const revokeOthers = vi.mocked(authClient.revokeOtherSessions)

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const FIREFOX_LINUX =
  'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0'

const ago = (ms: number) => new Date(Date.now() - ms)
const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000

function row(
  id: string,
  userAgent: string | null,
  updatedAt: Date,
  ipAddress: string | null = '113.161.1.1',
) {
  return {
    id,
    token: `token-${id}`,
    userId: 'u1',
    userAgent,
    ipAddress,
    createdAt: updatedAt,
    updatedAt,
    expiresAt: new Date(Date.now() + 7 * DAY),
  }
}

const THREE = [
  row('old', FIREFOX_LINUX, ago(2 * DAY), '14.231.2.2'),
  row('current', CHROME_WINDOWS, ago(HOUR)),
  row('recent', SAFARI_IPHONE, ago(3 * HOUR), '14.231.3.3'),
]

const ok = (data: unknown) => ({ data, error: null }) as never
const fail = (status: number, code?: string) =>
  ({ data: null, error: { status, code } }) as never
const never = () => new Promise<never>(() => {})

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(<SessionsCard />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}

const rows = () => screen.getAllByRole('listitem')
const othersButton = () =>
  screen.queryByRole('button', { name: 'Đăng xuất khỏi các thiết bị khác' })

beforeEach(() => {
  session.sessionId = 'current'
  list.mockReset()
  revoke.mockReset()
  revokeOthers.mockReset()
})

test('current session comes first, labelled "Thiết bị này", without a sign-out button', async () => {
  list.mockResolvedValue(ok(THREE))
  renderCard()

  const first = (await screen.findAllByRole('listitem'))[0] as HTMLElement
  expect(within(first).getByText('Chrome trên Windows')).toBeInTheDocument()
  expect(within(first).getByText('Thiết bị này')).toBeInTheDocument()
  expect(within(first).getByText(/Đang hoạt động/)).toBeInTheDocument()
  expect(
    within(first).queryByRole('button', { name: 'Đăng xuất' }),
  ).not.toBeInTheDocument()
})

test('other sessions are sorted by latest activity and show IP and relative time', async () => {
  list.mockResolvedValue(ok(THREE))
  renderCard()

  await screen.findAllByRole('listitem')
  const [, second, third] = rows() as HTMLElement[]
  expect(within(second!).getByText('Safari trên iPhone')).toBeInTheDocument()
  expect(
    within(second!).getByText('14.231.3.3 · Hoạt động 3 giờ trước'),
  ).toBeInTheDocument()
  expect(within(third!).getByText('Firefox trên Linux')).toBeInTheDocument()
  expect(
    within(third!).getByText('14.231.2.2 · Hoạt động 2 ngày trước'),
  ).toBeInTheDocument()
})

test('signing out one device sends its token, confirms and reloads the list', async () => {
  list.mockResolvedValue(ok(THREE))
  revoke.mockResolvedValue(ok({ status: true }))
  renderCard()

  await screen.findAllByRole('listitem')
  fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Đăng xuất' }))

  expect(await screen.findByText('Đã đăng xuất thiết bị.')).toBeInTheDocument()
  expect(revoke).toHaveBeenCalledWith({ token: 'token-recent' })
  expect(list).toHaveBeenCalledTimes(2)
})

test('two quick clicks on one row send one request; other rows stay usable', async () => {
  list.mockResolvedValue(ok(THREE))
  revoke.mockImplementation(never)
  renderCard()

  await screen.findAllByRole('listitem')
  const button = within(rows()[1]!).getByRole('button', { name: 'Đăng xuất' })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(
    await within(rows()[1]!).findByRole('button', { name: 'Đang đăng xuất…' }),
  ).toBeDisabled()
  expect(revoke).toHaveBeenCalledTimes(1)

  const other = within(rows()[2]!).getByRole('button', { name: 'Đăng xuất' })
  expect(other).toBeEnabled()
  fireEvent.click(other)
  await waitFor(() => expect(revoke).toHaveBeenCalledTimes(2))
  expect(revoke).toHaveBeenLastCalledWith({ token: 'token-old' })
})

test('signing out all other devices: one request on double click, then confirms', async () => {
  list.mockResolvedValue(ok(THREE))
  let finish!: (v: unknown) => void
  revokeOthers.mockReturnValue(new Promise((r) => (finish = r)) as never)
  renderCard()

  await screen.findAllByRole('listitem')
  const button = othersButton()!
  fireEvent.click(button)
  fireEvent.click(button)
  expect(
    await screen.findByRole('button', { name: 'Đang đăng xuất…' }),
  ).toBeDisabled()
  expect(revokeOthers).toHaveBeenCalledTimes(1)

  finish(ok({ status: true }))
  expect(
    await screen.findByText('Đã đăng xuất khỏi các thiết bị khác.'),
  ).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(2)
})

test('hides "Đăng xuất khỏi các thiết bị khác" when this is the only session', async () => {
  list.mockResolvedValue(ok([row('current', CHROME_WINDOWS, ago(HOUR))]))
  renderCard()

  await screen.findAllByRole('listitem')
  expect(othersButton()).not.toBeInTheDocument()
})

test('when no session matches the current id, no row is labelled "Thiết bị này"', async () => {
  session.sessionId = 'stale-id'
  list.mockResolvedValue(ok(THREE))
  renderCard()

  await screen.findAllByRole('listitem')
  expect(screen.queryByText('Thiết bị này')).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Đăng xuất' })).toHaveLength(3)
})

test('a failed sign-out still reloads the list and shows an error', async () => {
  list.mockResolvedValue(ok(THREE))
  revoke.mockResolvedValue(fail(400))
  renderCard()

  await screen.findAllByRole('listitem')
  fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Đăng xuất' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không đăng xuất được thiết bị. Vui lòng thử lại.',
  )
  expect(list).toHaveBeenCalledTimes(2)
})

test('429 shows the rate-limited message', async () => {
  list.mockResolvedValue(ok(THREE))
  revokeOthers.mockResolvedValue(fail(429))
  renderCard()

  await screen.findAllByRole('listitem')
  fireEvent.click(othersButton()!)

  expect(await screen.findByRole('alert')).toHaveTextContent(
    RATE_LIMITED_MESSAGE,
  )
})

test('shows a skeleton while loading', () => {
  list.mockImplementation(never)
  const { container } = renderCard()

  expect(
    container.querySelectorAll('[data-slot="skeleton"]').length,
  ).toBeGreaterThan(0)
})

test('a failed load shows an error and "Thử lại" loads again', async () => {
  list.mockResolvedValueOnce(fail(500)).mockResolvedValueOnce(ok(THREE))
  renderCard()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không tải được danh sách phiên.',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

  expect(await screen.findAllByRole('listitem')).toHaveLength(3)
})

test('unknown user agent and missing IP', async () => {
  list.mockResolvedValue(ok([row('x', null, ago(2 * DAY), null)]))
  session.sessionId = 'current'
  renderCard()

  const [only] = await screen.findAllByRole('listitem')
  expect(within(only!).getByText('Thiết bị không xác định')).toBeInTheDocument()
  expect(within(only!).getByText('Hoạt động 2 ngày trước')).toBeInTheDocument()
})

test('reloads the list when the current session changes (e.g. after changing the password)', async () => {
  list.mockResolvedValue(ok(THREE))
  const { rerender } = renderCard()
  await screen.findAllByRole('listitem')
  expect(list).toHaveBeenCalledTimes(1)

  // Đổi mật khẩu: server xóa mọi phiên và cấp phiên mới cho thiết bị này
  session.sessionId = 'rotated'
  list.mockResolvedValue(ok([row('rotated', CHROME_WINDOWS, ago(0))]))
  rerender(<SessionsCard />)

  await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  const [only] = await screen.findAllByRole('listitem')
  expect(await within(only!).findByText('Thiết bị này')).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})
