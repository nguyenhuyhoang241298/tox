import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { authClient } from '@/shared/api'
import { GoogleSignInButton } from './google-sign-in-button'

vi.mock('@/shared/api', () => ({
  authClient: { signIn: { social: vi.fn() } },
}))

const social = vi.mocked(authClient.signIn.social)
const ORIGIN = window.location.origin

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}

function renderButton(path = '/login') {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <GoogleSignInButton callbackPath="/history" errorPath="/login" />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => social.mockReset())

test('starts Google sign-in with absolute same-origin URLs', async () => {
  social.mockResolvedValue({
    data: { url: 'x', redirect: true },
    error: null,
  } as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(screen.getByRole('button', { name: 'Tiếp tục với Google' }))
  expect(social).toHaveBeenCalledWith({
    provider: 'google',
    callbackURL: `${ORIGIN}/history`,
    errorCallbackURL: `${ORIGIN}/login`,
  })
})

test('two quick clicks start only one flow, button stays locked while the page leaves', async () => {
  social.mockResolvedValue({
    data: { url: 'x', redirect: true },
    error: null,
  } as never)
  renderButton()
  const button = screen.getByRole('button', { name: 'Tiếp tục với Google' })
  fireEvent.click(button)
  fireEvent.click(button)
  const pending = await screen.findByRole('button', {
    name: 'Đang chuyển tới Google…',
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(social).toHaveBeenCalledTimes(1)
  // Đã thành công (trình duyệt đang chuyển tới Google) mà nút vẫn khóa
  expect(pending).toBeDisabled()
  expect(pending).toHaveTextContent('Đang chuyển tới Google…')
})

test('rate limited start shows the shared 429 message and unlocks', async () => {
  social.mockResolvedValue({ data: null, error: { status: 429 } } as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(screen.getByRole('button', { name: 'Tiếp tục với Google' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
  expect(
    screen.getByRole('button', { name: 'Tiếp tục với Google' }),
  ).toBeEnabled()
})

test('network error shows a Google-specific message', async () => {
  social.mockResolvedValue({ data: null, error: { status: 0 } } as never)
  const user = userEvent.setup()
  renderButton()
  await user.click(screen.getByRole('button', { name: 'Tiếp tục với Google' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Không kết nối được tới Google. Vui lòng thử lại.',
  )
})

test('callback error from the URL is shown, then removed from the URL keeping other params', async () => {
  renderButton(
    '/login?redirectTo=%2Fhistory&error=account_not_linked&error_description=x',
  )
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu (hoặc dùng Quên mật khẩu).',
  )
  await vi.waitFor(() =>
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/login?redirectTo=%2Fhistory',
    ),
  )
  // Vẫn hiện sau khi đã xóa khỏi URL
  expect(screen.getByRole('alert')).toBeInTheDocument()
})

test('unknown callback error code shows the generic message, never the raw code', () => {
  renderButton('/login?error=<b>hack</b>')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Không đăng nhập được bằng Google. Vui lòng thử lại.',
  )
})

test('no error in the URL shows no alert', () => {
  renderButton('/login')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
