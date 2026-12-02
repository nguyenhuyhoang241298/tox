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

/** Câu báo lỗi chung: 429 dùng RATE_LIMITED_MESSAGE, còn lại dùng `fallback`. */
export function toAuthErrorMessage(err: unknown, fallback: string): string {
  return isRateLimited(err) ? RATE_LIMITED_MESSAGE : fallback
}

/** Câu báo lỗi khi gửi lại link xác minh thất bại. */
export function toResendErrorMessage(err: unknown): string {
  return toAuthErrorMessage(err, 'Không gửi lại được. Vui lòng thử lại.')
}
