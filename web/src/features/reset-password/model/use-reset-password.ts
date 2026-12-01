import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/** Đặt mật khẩu mới bằng token trong link email. Server thu hồi mọi phiên đăng nhập. */
export function useResetPassword() {
  return useMutation<
    void,
    AuthApiError,
    { token: string; newPassword: string }
  >({
    mutationFn: async ({ token, newPassword }) => {
      const { error } = await authClient.resetPassword({ newPassword, token })
      throwIfAuthError(error)
    },
  })
}
