import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'
import type { SignUpValues } from './schema'

export function useSignUp() {
  return useMutation<void, AuthApiError, SignUpValues>({
    mutationFn: async (values) => {
      const { error } = await authClient.signUp.email({
        ...values,
        callbackURL: '/',
      })
      throwIfAuthError(error)
    },
  })
}
