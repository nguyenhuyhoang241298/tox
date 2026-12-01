import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'

/** Lỗi từ API xác thực (Better Auth), dạng mà các hook mutation ném ra. */
export interface AuthApiError {
  code?: string
  status: number
}

export const RATE_LIMITED_MESSAGE =
  'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'

/** Ném `{ code, status }` nếu Better Auth trả lỗi, để TanStack Query đưa vào `error` của mutation. */
export function throwIfAuthError(
  error: { code?: string; status: number } | null,
): void {
  if (error) throw { code: error.code, status: error.status }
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
