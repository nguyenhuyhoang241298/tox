import type { TurnstileInstance } from '@marsidev/react-turnstile'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react'

/** Nhãn nút gửi khi widget chưa có token. */
export const CAPTCHA_PENDING_LABEL = 'Đang kiểm tra bảo mật…'

/**
 * Quá thời gian này mà widget chưa tải xong (và chưa có token) thì coi như không tải được:
 * script bị chặn có thể treo mà không báo lỗi.
 */
export const CAPTCHA_LOAD_TIMEOUT_MS = 15_000

/** Trạng thái CAPTCHA của một form; truyền nguyên object vào `CaptchaField`. */
export interface Captcha {
  /** Token Turnstile hiện tại; `null` khi chưa giải xong, đã hết hạn hoặc vừa reset. */
  token: string | null
  /** Widget không tải/chạy được (mạng chặn Cloudflare, quá thời gian, trình duyệt không hỗ trợ). */
  loadFailed: boolean
  /** Bỏ token đã dùng và xin token mới. Gọi sau mỗi lần gửi form (token chỉ dùng được một lần). */
  reset: () => void
  /**
   * Gửi request kèm token hiện tại rồi reset widget (thành công hay lỗi). Chưa có token thì
   * không gửi, ném lỗi dạng `MISSING_RESPONSE` như server.
   */
  submit: <T>(send: (token: string) => Promise<T>) => Promise<T>
  /** Props nối với widget `<Turnstile>` (CaptchaField dùng). */
  widget: {
    ref: RefObject<TurnstileInstance | undefined>
    onWidgetLoad: (widgetId: string) => void
    onSuccess: (token: string) => void
    onExpire: () => void
    onError: () => void
    onUnsupported: () => void
  }
}

export function useCaptcha(): Captcha {
  const ref = useRef<TurnstileInstance | undefined>(undefined)
  const [token, setToken] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // Hẹn giờ báo lỗi nếu widget không tải được; hủy khi widget tải xong hoặc có token
  const loadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    loadTimer.current = setTimeout(
      () => setLoadFailed(true),
      CAPTCHA_LOAD_TIMEOUT_MS,
    )
    return () => clearTimeout(loadTimer.current)
  }, [])

  const reset = useCallback(() => {
    setToken(null)
    ref.current?.reset()
  }, [])

  const widget = useMemo(
    () => ({
      ref,
      onWidgetLoad: () => clearTimeout(loadTimer.current),
      onSuccess: (t: string) => {
        clearTimeout(loadTimer.current)
        setToken(t)
        setLoadFailed(false)
      },
      // Tự xin token mới (refreshExpired: 'manual'), không phụ thuộc thứ tự callback của Cloudflare
      onExpire: () => {
        setToken(null)
        ref.current?.reset()
      },
      onError: () => {
        setToken(null)
        setLoadFailed(true)
      },
      onUnsupported: () => {
        clearTimeout(loadTimer.current)
        setToken(null)
        setLoadFailed(true)
      },
    }),
    [],
  )

  const submit = useCallback(
    async <T>(send: (token: string) => Promise<T>): Promise<T> => {
      if (!token) throw { status: 400, code: 'MISSING_RESPONSE' }
      try {
        return await send(token)
      } finally {
        reset()
      }
    },
    [token, reset],
  )

  return { token, loadFailed, reset, submit, widget }
}
