// Bộ test CAPTCHA dùng chung cho mọi form gửi kèm token Turnstile (đăng nhập, đăng ký, quên mật khẩu).
// Chỉ dùng trong test; widget là bản giả `turnstileMock` (test-setup.ts).
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Mock } from 'vitest'
import { CAPTCHA_FAILED_MESSAGE } from '../auth-api'
import { CAPTCHA_PENDING_LABEL } from '../hooks/use-captcha'
import { turnstileMock } from './turnstile-mock'

type User = ReturnType<typeof userEvent.setup>

export interface CaptchaFormContract {
  /** Render form (bọc QueryClient, Router). */
  render: () => void
  /** Điền dữ liệu hợp lệ. */
  fill: (user: User) => Promise<void>
  /** Nhãn nút gửi lúc bình thường. */
  submitLabel: string
  /** Mock của hàm authClient mà form gọi. */
  api: Mock
  /** Giá trị trả về thành công / lỗi của `api`. */
  ok: unknown
  fail: (status: number, code?: string) => unknown
}

const headersOf = (token: string) =>
  expect.objectContaining({
    fetchOptions: { headers: { 'x-captcha-response': token } },
  })

export function captchaFormContract(c: CaptchaFormContract): void {
  describe('CAPTCHA', () => {
    const submit = () => screen.getByRole('button', { name: c.submitLabel })

    test('submit is disabled with the pending label until captcha solves', async () => {
      turnstileMock.autoSolve = false
      c.render()
      const pending = screen.getByRole('button', {
        name: CAPTCHA_PENDING_LABEL,
      })
      expect(pending).toBeDisabled()
      act(() => turnstileMock.solve('tok-a'))
      expect(submit()).toBeEnabled()
    })

    test('sends the captcha token in x-captcha-response', async () => {
      c.api.mockResolvedValue(c.ok)
      const user = userEvent.setup()
      c.render()
      await c.fill(user)
      await user.click(submit())
      await waitFor(() => expect(c.api).toHaveBeenCalledTimes(1))
      expect(c.api.mock.calls[0]?.[0]).toEqual(
        headersOf('test-captcha-token-1'),
      )
    })

    test('resets the widget after a failed submit and uses a new token', async () => {
      c.api.mockResolvedValue(c.fail(401, 'INVALID_EMAIL_OR_PASSWORD'))
      const user = userEvent.setup()
      c.render()
      await c.fill(user)
      await user.click(submit())
      await waitFor(() => expect(turnstileMock.resetCount).toBe(1))
      await waitFor(() => expect(submit()).toBeEnabled())
      await user.click(submit())
      await waitFor(() => expect(c.api).toHaveBeenCalledTimes(2))
      expect(c.api.mock.calls[1]?.[0]).toEqual(
        headersOf('test-captcha-token-2'),
      )
    })

    test('resets the widget after a successful submit', async () => {
      c.api.mockResolvedValue(c.ok)
      const user = userEvent.setup()
      c.render()
      await c.fill(user)
      await user.click(submit())
      await waitFor(() => expect(turnstileMock.resetCount).toBe(1))
    })

    test('shows the captcha message on 403 VERIFICATION_FAILED', async () => {
      c.api.mockResolvedValue(c.fail(403, 'VERIFICATION_FAILED'))
      const user = userEvent.setup()
      c.render()
      await c.fill(user)
      await user.click(submit())
      expect(await screen.findByRole('alert')).toHaveTextContent(
        CAPTCHA_FAILED_MESSAGE,
      )
    })
  })
}
