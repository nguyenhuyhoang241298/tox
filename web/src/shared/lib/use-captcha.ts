import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'

/** Trạng thái CAPTCHA của một form; truyền nguyên object vào `CaptchaField`. */
export interface Captcha {
  /** Token Turnstile hiện tại; `null` khi chưa giải xong, đã hết hạn hoặc vừa reset. */
  token: string | null
  /** Widget không tải/chạy được (ví dụ mạng chặn Cloudflare). */
  loadFailed: boolean
  /** Bỏ token đã dùng và xin token mới. Gọi sau mỗi lần gửi form (token chỉ dùng được một lần). */
  reset: () => void
  /** Props nối với widget `<Turnstile>` (CaptchaField dùng). */
  widget: {
    ref: RefObject<TurnstileInstance | undefined>
    onSuccess: (token: string) => void
    onExpire: () => void
    onError: () => void
  }
}

export function useCaptcha(): Captcha {
  const ref = useRef<TurnstileInstance | undefined>(undefined)
  const [token, setToken] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  const reset = useCallback(() => {
    setToken(null)
    ref.current?.reset()
  }, [])

  const widget = useMemo(
    () => ({
      ref,
      onSuccess: (t: string) => {
        setToken(t)
        setLoadFailed(false)
      },
      onExpire: () => setToken(null),
      onError: () => {
        setToken(null)
        setLoadFailed(true)
      },
    }),
    [],
  )

  return { token, loadFailed, reset, widget }
}
