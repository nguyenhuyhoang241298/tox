import { act, render, renderHook, screen } from '@testing-library/react'
import { turnstileMock } from '@/shared/config/turnstile-mock'
import { CAPTCHA_LOAD_FAILED_MESSAGE, useCaptcha } from '@/shared/lib'
import { CaptchaField } from './captcha-field'

function Harness() {
  return <CaptchaField captcha={useCaptcha()} />
}

test('shows the load-failed alert when the widget errors', () => {
  turnstileMock.autoSolve = false
  render(<Harness />)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  act(() => turnstileMock.fail())
  expect(screen.getByRole('alert')).toHaveTextContent(
    CAPTCHA_LOAD_FAILED_MESSAGE,
  )
  expect(CAPTCHA_LOAD_FAILED_MESSAGE).toBe(
    'Không tải được bước kiểm tra bảo mật. Kiểm tra kết nối rồi tải lại trang.',
  )
})

test('passes the test site key and interaction-only options', () => {
  render(<Harness />)
  expect(turnstileMock.lastProps?.siteKey).toBe('1x00000000000000000000AA')
  expect(turnstileMock.lastProps?.options).toMatchObject({
    appearance: 'interaction-only',
    refreshExpired: 'auto',
    language: 'vi',
  })
})

test('solving through the widget sets the token', () => {
  const { result } = renderHook(() => useCaptcha())
  render(<CaptchaField captcha={result.current} />)
  expect(result.current.token).toBe('test-captcha-token-1')
})
