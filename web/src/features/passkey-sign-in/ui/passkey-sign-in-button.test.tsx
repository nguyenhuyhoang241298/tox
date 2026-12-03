import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { authClient } from '@/shared/api'
import { PasskeySignInButton } from './passkey-sign-in-button'

vi.mock('@/shared/api', () => ({
  authClient: { signIn: { passkey: vi.fn() } },
}))

const passkey = vi.mocked(authClient.signIn.passkey)
const onSignedIn = vi.fn()
const GENERIC =
  'Không đăng nhập được bằng passkey. Hãy thử lại hoặc dùng mật khẩu.'

function stubWebAuthn(conditional: boolean | 'missing' = true) {
  const PKC = function PublicKeyCredential() {} as unknown as {
    isConditionalMediationAvailable?: () => Promise<boolean>
  }
  if (conditional !== 'missing')
    PKC.isConditionalMediationAvailable = () => Promise.resolve(conditional)
  vi.stubGlobal('PublicKeyCredential', PKC)
}

function renderButton(
  strict = false,
  signedIn: () => Promise<void> = onSignedIn,
) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  const ui = (
    <QueryClientProvider client={client}>
      <PasskeySignInButton onSignedIn={signedIn} />
    </QueryClientProvider>
  )
  render(strict ? <StrictMode>{ui}</StrictMode> : ui)
}

const button = () => screen.getByRole('button', { name: /passkey/ })
const ok = { data: {}, error: null } as never
const fail = (code: string, status = 400) =>
  ({ data: null, error: { code, status } }) as never

// Test chạy trên Node; tsconfig của web không có kiểu Node nên khai báo phần cần dùng
type Listener = (reason: unknown) => void
const nodeProcess = (
  globalThis as unknown as {
    process: {
      on(event: 'unhandledRejection', listener: Listener): void
      off(event: 'unhandledRejection', listener: Listener): void
    }
  }
).process

beforeEach(() => {
  passkey.mockReset()
  onSignedIn.mockReset()
  onSignedIn.mockResolvedValue(undefined)
  stubWebAuthn(true)
})
afterEach(() => vi.unstubAllGlobals())

test('runs autofill once on mount, even in StrictMode', async () => {
  passkey.mockReturnValue(new Promise(() => {}))
  renderButton(true)
  await waitFor(() => expect(passkey).toHaveBeenCalledTimes(1))
  expect(passkey).toHaveBeenCalledWith({ autoFill: true })
})

test.each([false, 'missing' as const])(
  'does not run autofill when conditional mediation is %s',
  async (value) => {
    stubWebAuthn(value)
    renderButton()
    await new Promise((r) => setTimeout(r, 20))
    expect(passkey).not.toHaveBeenCalled()
  },
)

test('an autofill error shows no alert', async () => {
  passkey.mockResolvedValue(fail('AUTHENTICATION_FAILED', 401))
  renderButton()
  await waitFor(() => expect(passkey).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(button()).toBeEnabled()
})

test('a successful autofill signs in', async () => {
  passkey.mockResolvedValue(ok)
  renderButton()
  await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
})

test('a failing onSignedIn after autofill leaves no unhandled rejection', async () => {
  const unhandled = vi.fn()
  nodeProcess.on('unhandledRejection', unhandled)
  try {
    passkey.mockResolvedValue(ok)
    // Hàm thường, không phải vi.fn: spy của Vitest tự gắn `.then` vào promise trả về nên che mất lỗi
    let calls = 0
    const failing = () => {
      calls += 1
      return Promise.reject(new Error('navigate failed'))
    }
    renderButton(false, failing)
    await waitFor(() => expect(calls).toBe(1))
    await new Promise((r) => setTimeout(r, 20))
    expect(unhandled).not.toHaveBeenCalled()
  } finally {
    nodeProcess.off('unhandledRejection', unhandled)
  }
})

test('the button starts a ceremony without autoFill', async () => {
  stubWebAuthn(false)
  passkey.mockResolvedValue(ok)
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(passkey).toHaveBeenCalledTimes(1)
  expect(passkey).toHaveBeenCalledWith()
  await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1))
})

test('two synchronous clicks send one request and show the pending label', async () => {
  stubWebAuthn(false)
  passkey.mockReturnValue(new Promise(() => {}))
  renderButton()
  fireEvent.click(button())
  fireEvent.click(button())
  expect(
    await screen.findByRole('button', { name: 'Đang chờ passkey…' }),
  ).toBeDisabled()
  expect(passkey).toHaveBeenCalledTimes(1)
})

test('a pending autofill does not disable the button', async () => {
  passkey.mockReturnValue(new Promise(() => {}))
  renderButton()
  await waitFor(() => expect(passkey).toHaveBeenCalledTimes(1))
  expect(button()).toBeEnabled()
  expect(button()).toHaveTextContent('Đăng nhập bằng passkey')
})

test('a server failure shows the generic message', async () => {
  stubWebAuthn(false)
  passkey.mockResolvedValue(fail('AUTHENTICATION_FAILED', 401))
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(await screen.findByRole('alert')).toHaveTextContent(GENERIC)
  expect(onSignedIn).not.toHaveBeenCalled()
})

test('an unknown client error shows the generic message', async () => {
  stubWebAuthn(false)
  passkey.mockResolvedValue(fail('UNKNOWN_ERROR', 400))
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(await screen.findByRole('alert')).toHaveTextContent(GENERIC)
})

test('a 429 shows the rate limit message', async () => {
  stubWebAuthn(false)
  passkey.mockResolvedValue(fail('TOO_MANY_REQUESTS', 429))
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần',
  )
})

test('cancelling the dialog is silent', async () => {
  stubWebAuthn(false)
  passkey.mockResolvedValue(fail('AUTH_CANCELLED', 400))
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  await waitFor(() => expect(button()).toBeEnabled())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('renders nothing without WebAuthn support', () => {
  vi.stubGlobal('PublicKeyCredential', undefined)
  renderButton()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(passkey).not.toHaveBeenCalled()
})
