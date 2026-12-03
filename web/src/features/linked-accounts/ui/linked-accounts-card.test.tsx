import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { authClient } from '@/shared/api'
import { env } from '@/shared/config'
import { LinkedAccountsCard } from './linked-accounts-card'

vi.mock('@/entities/session', async () => {
  const { authClient } = await import('@/shared/api')
  const { useMutation } = await import('@tanstack/react-query')
  return {
    useSession: () => ({
      user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
      sessionId: 's1',
      isPending: false,
      refetch: vi.fn(),
    }),
    useSignOut: () =>
      useMutation({
        mutationFn: async () => {
          await authClient.signOut()
        },
      }),
  }
})
vi.mock('@/shared/api', () => ({
  authClient: {
    listAccounts: vi.fn(),
    linkSocial: vi.fn(),
    unlinkAccount: vi.fn(),
    signOut: vi.fn(),
  },
}))
vi.mock('@/shared/config', () => ({ env: { VITE_GOOGLE_ENABLED: true } }))

const list = vi.mocked(authClient.listAccounts)
const link = vi.mocked(authClient.linkSocial)
const unlink = vi.mocked(authClient.unlinkAccount)
const signOut = vi.mocked(authClient.signOut)

const ok = (data: unknown) => ({ data, error: null }) as never
const fail = (status: number, code?: string) =>
  ({ data: null, error: { status, code } }) as never
const never = () => new Promise<never>(() => {})

const credential = { id: 'acc-cred', providerId: 'credential' }
const google = { id: 'acc-google', providerId: 'google' }

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderCard(url = '/settings/security') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <LinkedAccountsCard />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const location = () => screen.getByTestId('location').textContent

beforeEach(() => {
  env.VITE_GOOGLE_ENABLED = true
  list.mockReset()
  link.mockReset()
  unlink.mockReset()
  signOut.mockReset()
})

test('not linked: shows "Chưa liên kết" and a "Liên kết" button', async () => {
  list.mockResolvedValue(ok([credential]))
  renderCard()

  expect(await screen.findByText('Chưa liên kết')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Liên kết' })).toBeEnabled()
})

test('linked with a password: shows "Đã liên kết" and a "Hủy liên kết" button', async () => {
  list.mockResolvedValue(ok([credential, google]))
  renderCard()

  expect(await screen.findByText('Đã liên kết')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Hủy liên kết' })).toBeEnabled()
})

test('Google only: no unlink button, explains it is the only sign-in method', async () => {
  list.mockResolvedValue(ok([google]))
  renderCard()

  expect(
    await screen.findByText(
      'Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được.',
    ),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Hủy liên kết' }),
  ).not.toBeInTheDocument()
})

test('two quick clicks on "Liên kết" call linkSocial once with the security page URLs', async () => {
  list.mockResolvedValue(ok([credential]))
  link.mockImplementation(never)
  renderCard()

  const button = await screen.findByRole('button', { name: 'Liên kết' })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(
    await screen.findByRole('button', { name: 'Đang chuyển tới Google…' }),
  ).toBeDisabled()
  expect(link).toHaveBeenCalledTimes(1)
  const origin = window.location.origin
  expect(link).toHaveBeenCalledWith({
    provider: 'google',
    callbackURL: `${origin}/settings/security?linked=google`,
    errorCallbackURL: `${origin}/settings/security`,
  })
})

test('two quick clicks on "Hủy liên kết" call unlinkAccount once, then the list reloads', async () => {
  list
    .mockResolvedValueOnce(ok([credential, google]))
    .mockResolvedValue(ok([credential]))
  let finish!: (value: unknown) => void
  unlink.mockImplementation(
    () => new Promise((resolve) => (finish = resolve)) as never,
  )
  renderCard()

  const button = await screen.findByRole('button', { name: 'Hủy liên kết' })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(
    await screen.findByRole('button', { name: 'Đang hủy liên kết…' }),
  ).toBeDisabled()
  expect(unlink).toHaveBeenCalledTimes(1)
  expect(unlink).toHaveBeenCalledWith({ accountId: 'acc-google' })

  finish(ok({ status: true }))
  expect(await screen.findByText('Đã hủy liên kết Google.')).toBeInTheDocument()
  expect(await screen.findByText('Chưa liên kết')).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(2)
})

test('?linked=google shows a success message once and is removed from the URL', async () => {
  list.mockResolvedValue(ok([credential, google]))
  renderCard('/settings/security?linked=google')

  expect(await screen.findByText('Đã liên kết Google.')).toBeInTheDocument()
  await waitFor(() => expect(location()).toBe('/settings/security'))
})

test('?error=… shows the Vietnamese message, never error_description, and clears both', async () => {
  list.mockResolvedValue(ok([credential]))
  renderCard(
    '/settings/security?error=email_does_not_match&error_description=Email%20mismatch',
  )

  expect(
    await screen.findByText(
      'Email Google khác email tài khoản TOX. Hãy chọn tài khoản Google dùng cùng email.',
    ),
  ).toBeInTheDocument()
  expect(screen.queryByText(/Email mismatch/)).not.toBeInTheDocument()
  await waitFor(() => expect(location()).toBe('/settings/security'))
})

test('link returns 403 SESSION_NOT_FRESH: "Đăng nhập lại" signs out, then goes to /login with redirectTo', async () => {
  list.mockResolvedValue(ok([credential]))
  link.mockResolvedValue(fail(403, 'SESSION_NOT_FRESH'))
  let signedOutAt: string | null = null
  signOut.mockImplementation(async () => {
    signedOutAt = location()
    return ok({ success: true })
  })
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Liên kết' }))
  expect(
    await screen.findByText('Vì an toàn, hãy đăng nhập lại để tiếp tục.'),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập lại' }))

  await waitFor(() =>
    expect(location()).toBe('/login?redirectTo=%2Fsettings%2Fsecurity'),
  )
  expect(signOut).toHaveBeenCalledTimes(1)
  expect(signedOutAt).toBe('/settings/security')
})

test('unlink returns 403 SESSION_NOT_FRESH: asks to sign in again', async () => {
  list.mockResolvedValue(ok([credential, google]))
  unlink.mockResolvedValue(fail(403, 'SESSION_NOT_FRESH'))
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Hủy liên kết' }))

  expect(
    await screen.findByText('Vì an toàn, hãy đăng nhập lại để tiếp tục.'),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Đăng nhập lại' }),
  ).toBeInTheDocument()
})

test('load error: shows the error and "Thử lại" loads again', async () => {
  list.mockResolvedValueOnce(fail(500)).mockResolvedValue(ok([credential]))
  renderCard()

  expect(
    await screen.findByText('Không tải được tài khoản liên kết.'),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

  expect(await screen.findByText('Chưa liên kết')).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(2)
})

test('Google disabled: renders nothing', () => {
  env.VITE_GOOGLE_ENABLED = false
  list.mockResolvedValue(ok([credential]))
  renderCard()

  expect(screen.queryByText('Tài khoản liên kết')).not.toBeInTheDocument()
  expect(list).not.toHaveBeenCalled()
})

test('two quick clicks on "Đăng nhập lại" sign out once', async () => {
  list.mockResolvedValue(ok([credential]))
  link.mockResolvedValue(fail(403, 'SESSION_NOT_FRESH'))
  signOut.mockImplementation(never)
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Liên kết' }))
  const again = await screen.findByRole('button', { name: 'Đăng nhập lại' })
  fireEvent.click(again)
  fireEvent.click(again)

  expect(
    await screen.findByRole('button', { name: 'Đang đăng xuất…' }),
  ).toBeDisabled()
  expect(signOut).toHaveBeenCalledTimes(1)
})
