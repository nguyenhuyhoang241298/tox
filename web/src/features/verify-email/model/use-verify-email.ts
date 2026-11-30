import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import type { VerifyEmailError } from './errors'

interface VerifyEmailInput {
  token: string
  password: string
}

export function useVerifyEmail() {
  return useMutation<
    { alreadyVerified: boolean },
    VerifyEmailError,
    VerifyEmailInput
  >({
    mutationFn: async (body) => {
      const { data, error } = await authClient.$fetch<{
        alreadyVerified?: boolean
      }>('/verify-email-with-password', { method: 'POST', body })
      if (error) {
        // better-fetch spreads the JSON error body (incl. `code`) onto the error
        const { code } = error as { code?: string }
        throw { code, status: error.status }
      }
      return { alreadyVerified: data?.alreadyVerified === true }
    },
  })
}
