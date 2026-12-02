import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import {
  captchaHeaders,
  throwIfAuthError,
  type AuthApiError,
} from '@/shared/lib'

/** Xin link đặt lại mật khẩu cho một email. Server luôn trả thành công với email hợp lệ. */
export function useRequestPasswordReset() {
  return useMutation<
    void,
    AuthApiError,
    { email: string; captchaToken: string }
  >({
    mutationFn: async ({ email, captchaToken }) => {
      const { error } = await authClient.requestPasswordReset({
        email,
        fetchOptions: { headers: captchaHeaders(captchaToken) },
      })
      throwIfAuthError(error)
    },
  })
}
