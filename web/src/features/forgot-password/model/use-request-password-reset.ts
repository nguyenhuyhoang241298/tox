import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/** Xin link đặt lại mật khẩu cho một email. Server luôn trả thành công với email hợp lệ. */
export function useRequestPasswordReset() {
  return useMutation<void, AuthApiError, string>({
    mutationFn: async (email) => {
      const { error } = await authClient.requestPasswordReset({ email })
      throwIfAuthError(error)
    },
  })
}
