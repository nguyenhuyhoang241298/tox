import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'

/** Lỗi từ API xác thực (Better Auth), dạng mà các hook mutation ném ra. */
export interface AuthApiError {
  code?: string
  status: number
  /** Số giây phải chờ (429 do khóa/chờ đăng nhập); lấy từ body của server. */
  retryAfter?: number
}

export const RATE_LIMITED_MESSAGE =
  'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'

/**
 * Ném `{ code, status, retryAfter? }` nếu Better Auth trả lỗi, để TanStack Query đưa vào `error` của mutation.
 * `retryAfter` chỉ được chuyển tiếp khi là số.
 */
export function throwIfAuthError(
  error: { code?: string; status: number; retryAfter?: unknown } | null,
): void {
  if (!error) return
  const { code, status, retryAfter } = error
  throw {
    code,
    status,
    ...(typeof retryAfter === 'number' && { retryAfter }),
  }
}

/** Gửi lại link xác minh email. Dùng `isPending` để khóa nút trong lúc gửi. */
export function useResendVerificationEmail() {
  return useMutation<void, AuthApiError, string>({
    mutationFn: async (email) => {
      const { error } = await authClient.sendVerificationEmail({
        email,
        callbackURL: '/',
      })
      throwIfAuthError(error)
    },
  })
}

/** Lỗi do chạm giới hạn tần suất (HTTP 429). */
export function isRateLimited(err: unknown): boolean {
  return ((err ?? {}) as Partial<AuthApiError>).status === 429
}

/** Server từ chối vì phiên tạo từ 10 phút trở lên (403 `SESSION_NOT_FRESH`): phải đăng nhập lại. */
export function isSessionNotFresh(err: unknown): boolean {
  return (err as Partial<AuthApiError> | null)?.code === 'SESSION_NOT_FRESH'
}

/** Header chứa token Turnstile; server (plugin `captcha` của Better Auth) đọc header này. */
export const CAPTCHA_HEADER = 'x-captcha-response'

/** Header gửi kèm request cần CAPTCHA (đăng ký, đăng nhập, xin link đặt lại). */
export function captchaHeaders(token: string): Record<string, string> {
  return { [CAPTCHA_HEADER]: token }
}

export const CAPTCHA_FAILED_MESSAGE =
  'Không xác minh được bạn không phải robot. Vui lòng thử lại.'
export const CAPTCHA_UNAVAILABLE_MESSAGE =
  'Không kiểm tra bảo mật được lúc này. Vui lòng thử lại sau.'
export const CAPTCHA_LOAD_FAILED_MESSAGE =
  'Không tải được bước kiểm tra bảo mật. Kiểm tra kết nối rồi tải lại trang.'

/**
 * Câu báo cho lỗi CAPTCHA của server, hoặc `null` nếu không phải lỗi CAPTCHA.
 * Mã lỗi của plugin: 400 MISSING_RESPONSE, 403 VERIFICATION_FAILED, 500 UNKNOWN_ERROR (Cloudflare lỗi).
 */
export function toCaptchaErrorMessage(err: unknown): string | null {
  const { code } = (err ?? {}) as Partial<AuthApiError>
  if (code === 'MISSING_RESPONSE' || code === 'VERIFICATION_FAILED')
    return CAPTCHA_FAILED_MESSAGE
  if (code === 'UNKNOWN_ERROR') return CAPTCHA_UNAVAILABLE_MESSAGE
  return null
}

/**
 * Như `toAuthErrorMessage` nhưng bỏ qua ánh xạ CAPTCHA: dùng cho endpoint không có CAPTCHA (passkey), vì client
 * passkey trả `UNKNOWN_ERROR` cho lỗi trình duyệt, trùng mã lỗi CAPTCHA "không kiểm tra bảo mật được".
 */
export function toRateLimitedOr(err: unknown, fallback: string): string {
  return isRateLimited(err) ? RATE_LIMITED_MESSAGE : fallback
}

/** Câu báo lỗi chung: lỗi CAPTCHA, rồi 429 (RATE_LIMITED_MESSAGE), còn lại dùng `fallback`. */
export function toAuthErrorMessage(err: unknown, fallback: string): string {
  return (
    toCaptchaErrorMessage(err) ??
    (isRateLimited(err) ? RATE_LIMITED_MESSAGE : fallback)
  )
}

/** Câu báo lỗi khi gửi lại link xác minh thất bại. */
export function toResendErrorMessage(err: unknown): string {
  return toAuthErrorMessage(err, 'Không gửi lại được. Vui lòng thử lại.')
}
