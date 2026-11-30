import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import type { VerifyEmailError } from './errors'

export function useResendVerification() {
  return useMutation<void, VerifyEmailError, string>({
    mutationFn: async (email) => {
      const { error } = await authClient.sendVerificationEmail({
        email,
        callbackURL: '/',
      })
      if (error) throw { code: error.code, status: error.status }
    },
  })
}
