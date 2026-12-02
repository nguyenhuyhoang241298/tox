import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/** Đổi mật khẩu khi đang đăng nhập. Server luôn thu hồi các phiên khác và cấp cookie phiên mới cho thiết bị này. */
export function useChangePassword() {
  return useMutation<
    void,
    AuthApiError,
    { currentPassword: string; newPassword: string }
  >({
    mutationFn: async ({ currentPassword, newPassword }) => {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      })
      throwIfAuthError(error)
    },
  })
}
