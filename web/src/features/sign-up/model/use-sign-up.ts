import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import type { SignUpError } from './errors'
import type { SignUpValues } from './schema'

export function useSignUp() {
  return useMutation<void, SignUpError, SignUpValues>({
    mutationFn: async (values) => {
      const { error } = await authClient.signUp.email({
        ...values,
        callbackURL: '/',
      })
      if (error) throw { code: error.code, status: error.status }
    },
  })
}
