import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router'
import { useSession } from '@/entities/session'
import { authClient } from '@/shared/api'
import { PasskeyNudge } from './passkey-nudge'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', () => ({
  authClient: {
    passkey: { listUserPasskeys: vi.fn(), addPasskey: vi.fn() },
    signOut: vi.fn(),
  },
}))

const list = vi.mocked(authClient.passkey.listUserPasskeys)
const add = vi.mocked(authClient.passkey.addPasskey)
const ok = (data: unknown) => ({ data, error: null }) as never
const fail = (status: number, code?: string) =>
  ({ data: null, error: { status, code, message: 'x' } }) as never

const NOW = new Date('2026-12-03T10:00:00Z')
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000)
const TITLE = 'Đăng nhập nhanh hơn bằng passkey'
const DONE = 'Đã tạo passkey. Lần sau bạn có thể đăng nhập bằng passkey.'

/** Giả cả `setTimeout` (đồng hồ vẫn chạy theo thời gian thật để `waitFor` và TanStack Query hoạt động). */
function fakeTimeouts() {
  vi.useFakeTimers({
    toFake: ['Date', 'setTimeout', 'clearTimeout'],
    now: NOW,
    shouldAdvanceTime: true,
  })
}

function setSession(createdAt: Date | null = minutesAgo(1)) {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: 'u1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: true,
      role: 'student',
    },
    sessionId: 's1',
    sessionCreatedAt: createdAt,
    isPending: false,
    refetch: vi.fn(),
  })
}

function stubPlatform(available: boolean) {
  const PublicKeyCredential = Object.assign(function () {}, {
    isUserVerifyingPlatformAuthenticatorAvailable: () =>
      Promise.resolve(available),
  })
  vi.stubGlobal('PublicKeyCredential', PublicKeyCredential)
}

function renderNudge(path = '/', withLink = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <PasskeyNudge />
        {withLink && <Link to="/other">Trang khác</Link>}
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Chờ các kiểm tra bất đồng bộ xong (danh sách passkey đã được gọi và không còn đang chờ). */
async function settle() {
  await waitFor(() => expect(list).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 20))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  localStorage.clear()
  list.mockReset().mockResolvedValue(ok([]))
  add.mockReset()
  setSession()
  stubPlatform(true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('shows the invitation when all five conditions hold', async () => {
  renderNudge()
  expect(await screen.findByText(TITLE)).toBeInTheDocument()
  expect(
    screen.getByText(
      'Dùng vân tay, khuôn mặt hoặc mã khóa màn hình thay mật khẩu.',
    ),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tạo passkey' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Để sau' })).toBeVisible()
})

test('renders nothing while the checks are pending', () => {
  list.mockReturnValue(new Promise(() => {}))
  const { container } = renderNudge()
  expect(container).toBeEmptyDOMElement()
})

test('session of 9 minutes is still fresh, 10 minutes is not', async () => {
  setSession(minutesAgo(9))
  const first = renderNudge()
  expect(await screen.findByText(TITLE)).toBeInTheDocument()
  first.unmount()

  setSession(minutesAgo(10))
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('hidden for an 11 minute session', async () => {
  setSession(minutesAgo(11))
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('hidden when the user already has a passkey', async () => {
  list.mockResolvedValue(
    ok([{ id: 'pk1', name: 'x', createdAt: NOW.toISOString() }]),
  )
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('hidden when snoozed within 30 days', async () => {
  localStorage.setItem(
    'tox:passkey-nudge:u1',
    new Date(NOW.getTime() - 29 * 86_400_000).toISOString(),
  )
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('shown again after the 30 day snooze', async () => {
  localStorage.setItem(
    'tox:passkey-nudge:u1',
    new Date(NOW.getTime() - 31 * 86_400_000).toISOString(),
  )
  renderNudge()
  expect(await screen.findByText(TITLE)).toBeInTheDocument()
})

test('hidden on /settings/security', async () => {
  renderNudge('/settings/security')
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('hidden without a platform authenticator', async () => {
  stubPlatform(false)
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('hidden when WebAuthn is unsupported', async () => {
  vi.stubGlobal('PublicKeyCredential', undefined)
  renderNudge()
  await settle()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('"Để sau" hides at once and remembers the choice', async () => {
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Để sau' }))
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
  expect(localStorage.getItem('tox:passkey-nudge:u1')).toBe(NOW.toISOString())
})

test('"Để sau" still hides when storage throws', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Để sau' }))
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('double click on "Tạo passkey" sends one request', async () => {
  add.mockResolvedValue(ok({}))
  renderNudge()
  const button = await screen.findByRole('button', { name: 'Tạo passkey' })
  list.mockResolvedValue(
    ok([{ id: 'pk1', name: 'x', createdAt: NOW.toISOString() }]),
  )
  fireEvent.click(button)
  fireEvent.click(button)
  expect(await screen.findByText(DONE)).toBeInTheDocument()
  expect(add).toHaveBeenCalledTimes(1)
})

test('hides when the session stops being fresh, without navigation', async () => {
  fakeTimeouts()
  const createdAt = minutesAgo(9)
  setSession(createdAt)
  renderNudge()
  expect(await screen.findByText(TITLE)).toBeInTheDocument()

  const expiresAt = createdAt.getTime() + 10 * 60_000
  act(() => vi.advanceTimersByTime(expiresAt - 1 - Date.now()))
  expect(screen.getByText(TITLE)).toBeInTheDocument()

  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('success replaces the buttons with a short message, then hides after 5 s', async () => {
  fakeTimeouts()
  add.mockResolvedValue(ok({}))
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo passkey' }))
  list.mockResolvedValue(
    ok([{ id: 'pk1', name: 'x', createdAt: NOW.toISOString() }]),
  )

  expect(await screen.findByRole('status')).toHaveTextContent(DONE)
  expect(screen.queryByRole('button', { name: 'Tạo passkey' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Để sau' })).toBeNull()
  // Danh sách tải lại (đã có passkey) không làm mất câu báo ngay
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  expect(screen.getByText(DONE)).toBeInTheDocument()

  act(() => vi.advanceTimersByTime(4_900))
  expect(screen.getByText(DONE)).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(200))
  expect(screen.queryByText(DONE)).not.toBeInTheDocument()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('the success message hides on route change', async () => {
  add.mockResolvedValue(ok({}))
  renderNudge('/', true)
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo passkey' }))
  expect(await screen.findByText(DONE)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('link', { name: 'Trang khác' }))
  expect(screen.queryByText(DONE)).not.toBeInTheDocument()
  expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
})

test('shows a pending label while creating', async () => {
  add.mockReturnValue(new Promise(() => {}))
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo passkey' }))
  expect(
    await screen.findByRole('button', { name: 'Đang tạo…' }),
  ).toBeDisabled()
})

test('cancelling the dialog keeps the invitation, silently', async () => {
  add.mockResolvedValue(fail(400, 'ERROR_CEREMONY_ABORTED'))
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo passkey' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Tạo passkey' })).toBeEnabled(),
  )
  expect(screen.getByText(TITLE)).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('other failures show an error and keep the invitation', async () => {
  add.mockResolvedValue(fail(500))
  renderNudge()
  fireEvent.click(await screen.findByRole('button', { name: 'Tạo passkey' }))
  expect(
    await screen.findByText('Không tạo được passkey. Vui lòng thử lại.'),
  ).toBeInTheDocument()
  expect(screen.getByText(TITLE)).toBeInTheDocument()
})
