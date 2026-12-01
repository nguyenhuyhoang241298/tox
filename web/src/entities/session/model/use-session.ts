import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'

export type SessionUser = { id: string; name: string; email: string }

export function useSession(): {
  user: SessionUser | null
  isPending: boolean
  refetch: () => Promise<void>
} {
  const { data, isPending, refetch } = authClient.useSession()
  const user = data?.user
  return {
    user: user ? { id: user.id, name: user.name, email: user.email } : null,
    isPending,
    refetch: async () => {
      await refetch()
    },
  }
}

/** Đăng xuất; dùng `isPending` để khóa nút trong lúc gọi API. */
export function useSignOut() {
  return useMutation<void, { code?: string; status: number }>({
    mutationFn: async () => {
      const { error } = await authClient.signOut()
      if (error) throw { code: error.code, status: error.status }
    },
  })
}
