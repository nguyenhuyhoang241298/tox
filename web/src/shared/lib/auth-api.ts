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

/** Câu báo lỗi khi gửi lại link xác minh thất bại. */
export function toResendErrorMessage(err: unknown): string {
  const { status } = (err ?? {}) as Partial<AuthApiError>
  return status === 429
    ? RATE_LIMITED_MESSAGE
    : 'Không gửi lại được. Vui lòng thử lại.'
}
