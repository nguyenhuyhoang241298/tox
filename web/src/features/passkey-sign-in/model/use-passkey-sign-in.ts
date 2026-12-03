import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/**
 * Đăng nhập bằng passkey. `autoFill: true` chạy conditional mediation (gợi ý passkey ngay ở ô email của trình duyệt);
 * không có thì mở hộp thoại chọn passkey. Client không ném lỗi WebAuthn mà trả `{ error }`, nên lỗi hủy hộp thoại
 * cũng đến đây dưới dạng `AuthApiError` (xem `isPasskeyCancel`). Endpoint passkey không có CAPTCHA.
 */
export function usePasskeySignIn() {
  return useMutation<void, AuthApiError, { autoFill?: boolean }>({
    mutationFn: async ({ autoFill }) => {
      const { error } = await (autoFill
        ? authClient.signIn.passkey({ autoFill: true })
        : authClient.signIn.passkey())
      throwIfAuthError(error)
    },
  })
}
