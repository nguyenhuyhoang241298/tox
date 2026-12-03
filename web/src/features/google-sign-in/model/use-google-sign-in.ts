import { useMutation } from '@tanstack/react-query'
import { useRef } from 'react'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/**
 * Bắt đầu luồng Google; client Better Auth tự chuyển trang tới Google khi thành công.
 * URL tuyệt đối của web: ở local API (8080) khác origin với web (5173), đường dẫn tương đối sẽ về API.
 * `start()` chặn lần bấm thứ hai trước khi nút kịp render `disabled` (hai click đồng bộ).
 * `redirectTo` là đường dẫn nội bộ đã qua `safeRedirect`; trang lỗi giữ nó để thử lại vẫn về đúng chỗ.
 */
export function useGoogleSignIn(redirectTo = '/') {
  const inFlight = useRef(false)
  const mutation = useMutation<void, AuthApiError, void>({
    mutationFn: async () => {
      const origin = window.location.origin
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: `${origin}${redirectTo}`,
        newUserCallbackURL: `${origin}${redirectTo}`,
        errorCallbackURL:
          redirectTo === '/'
            ? `${origin}/login`
            : `${origin}/login?${new URLSearchParams({ redirectTo })}`,
      })
      throwIfAuthError(error)
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  function start() {
    if (inFlight.current) return
    inFlight.current = true
    mutation.mutate()
  }

  return { mutation, start }
}
