import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import type { SignInError } from './errors'

/** Gửi lại link xác minh cho email vừa đăng nhập (cùng endpoint với trang /verify-email). */
export function useResendVerification() {
  return useMutation<void, SignInError, string>({
    mutationFn: async (email) => {
      const { error } = await authClient.sendVerificationEmail({
        email,
        callbackURL: '/',
      })
      if (error) throw { code: error.code, status: error.status }
    },
  })
}
