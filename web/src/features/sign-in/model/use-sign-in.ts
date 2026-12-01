import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import type { SignInError } from './errors'
import type { SignInValues } from './schema'

export function useSignIn() {
  return useMutation<void, SignInError, SignInValues>({
    mutationFn: async (values) => {
      const { error } = await authClient.signIn.email({
        ...values,
        rememberMe: true,
      })
      if (error) throw { code: error.code, status: error.status }
    },
  })
}
