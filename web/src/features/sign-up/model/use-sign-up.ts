import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import {
  captchaHeaders,
  throwIfAuthError,
  type AuthApiError,
} from '@/shared/lib'
import type { SignUpValues } from './schema'

export function useSignUp() {
  return useMutation<
    void,
    AuthApiError,
    SignUpValues & { captchaToken: string }
  >({
    mutationFn: async ({ captchaToken, ...values }) => {
      const { error } = await authClient.signUp.email({
        ...values,
        callbackURL: '/',
        fetchOptions: { headers: captchaHeaders(captchaToken) },
      })
      throwIfAuthError(error)
    },
  })
}
