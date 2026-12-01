import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'
import type { SignInValues } from './schema'

export function useSignIn() {
  return useMutation<void, AuthApiError, SignInValues>({
    mutationFn: async (values) => {
      const { error } = await authClient.signIn.email({
        ...values,
        rememberMe: true,
      })
      throwIfAuthError(error)
    },
  })
}
