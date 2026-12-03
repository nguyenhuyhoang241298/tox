import { useMutation } from '@tanstack/react-query'
import { useSession } from '@/entities/session'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

/** Bật/tắt bong bóng chat AI (`user.aiChatEnabled`); xong thì nạp lại phiên để `AppShell` đổi theo. */
export function useSetAiChatEnabled() {
  const { refetch } = useSession()
  return useMutation<void, AuthApiError, boolean>({
    mutationFn: async (aiChatEnabled) => {
      const { error } = await authClient.updateUser({ aiChatEnabled })
      throwIfAuthError(error)
      await refetch()
    },
  })
}
