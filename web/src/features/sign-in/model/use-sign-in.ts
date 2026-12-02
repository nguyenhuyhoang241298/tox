import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import {
  captchaHeaders,
  throwIfAuthError,
  type AuthApiError,
} from '@/shared/lib'
import type { SignInValues } from './schema'

export function useSignIn() {
  return useMutation<
    void,
    AuthApiError,
    SignInValues & { captchaToken: string }
  >({
    mutationFn: async ({ captchaToken, ...values }) => {
      const { error } = await authClient.signIn.email({
        ...values,
        rememberMe: true,
        fetchOptions: { headers: captchaHeaders(captchaToken) },
      })
      throwIfAuthError(error)
    },
  })
}
