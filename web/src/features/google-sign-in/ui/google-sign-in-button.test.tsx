import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { authClient } from '@/shared/api'
import { env } from '@/shared/config'
import { GoogleSignInButton } from './google-sign-in-button'

vi.mock('@/shared/api', () => ({
  authClient: { signIn: { social: vi.fn() } },
}))
vi.mock('@/shared/config', () => ({ env: { VITE_GOOGLE_ENABLED: true } }))

const social = vi.mocked(authClient.signIn.social)

function renderButton(props: { redirectTo?: string } = {}) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <GoogleSignInButton {...props} />
    </QueryClientProvider>,
  )
}

const button = () => screen.getByRole('button', { name: /Google/ })

beforeEach(() => {
  social.mockReset()
  env.VITE_GOOGLE_ENABLED = true
})

test('starts the Google flow with absolute web URLs', async () => {
  social.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  const origin = window.location.origin
  expect(social).toHaveBeenCalledTimes(1)
  expect(social).toHaveBeenCalledWith({
    provider: 'google',
    callbackURL: `${origin}/`,
    newUserCallbackURL: `${origin}/`,
    errorCallbackURL: `${origin}/login`,
  })
})

test('keeps redirectTo for success and for the error page', async () => {
  social.mockResolvedValue({ data: {}, error: null } as never)
  const user = userEvent.setup()
  renderButton({ redirectTo: '/history?tab=2' })
  await user.click(button())
  const origin = window.location.origin
  expect(social).toHaveBeenCalledWith({
    provider: 'google',
    callbackURL: `${origin}/history?tab=2`,
    newUserCallbackURL: `${origin}/history?tab=2`,
    errorCallbackURL: `${origin}/login?redirectTo=%2Fhistory%3Ftab%3D2`,
  })
})

test('two quick clicks start the flow once', async () => {
  social.mockReturnValue(new Promise(() => {}) as never)
  renderButton()
  const target = button()
  fireEvent.click(target)
  fireEvent.click(target)
  await screen.findByRole('button', { name: 'Đang chuyển tới Google…' })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(social).toHaveBeenCalledTimes(1)
})

test('shows a pending label and is disabled while redirecting', async () => {
  social.mockReturnValue(new Promise(() => {}) as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(
    screen.getByRole('button', { name: 'Đang chuyển tới Google…' }),
  ).toBeDisabled()
})

test('a server error shows an alert and enables the button again', async () => {
  social.mockResolvedValue({ data: null, error: { status: 500 } } as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(button())
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không đăng nhập được bằng Google. Vui lòng thử lại.',
  )
  expect(
    screen.getByRole('button', { name: 'Tiếp tục với Google' }),
  ).toBeEnabled()
})

test('separates itself from the email form with "hoặc"', () => {
  renderButton()
  expect(screen.getByText('hoặc')).toBeInTheDocument()
})

test('renders nothing when Google is turned off', () => {
  env.VITE_GOOGLE_ENABLED = false
  renderButton()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  expect(screen.queryByText('hoặc')).not.toBeInTheDocument()
})
