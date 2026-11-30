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

export function useSignOut(): () => Promise<void> {
  return async () => {
    await authClient.signOut()
  }
}
