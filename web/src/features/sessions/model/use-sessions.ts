import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

export const SESSIONS_QUERY_KEY = ['auth', 'sessions'] as const
const REVOKE_SESSION_KEY = ['auth', 'revoke-session'] as const

export type SessionItem = {
  id: string
  token: string
  userAgent: string | null
  ipAddress: string | null
  updatedAt: Date
}

/**
 * Các phiên còn hạn của người dùng (endpoint `/list-sessions` của Better Auth).
 * Khóa theo `currentSessionId`: phiên hiện tại đổi (đổi mật khẩu cấp phiên mới, xóa mọi phiên cũ) thì tải lại danh
 * sách, để không còn dòng cũ và không hiện nút "Đăng xuất" cho chính thiết bị đang dùng.
 */
export function useSessionsQuery(currentSessionId: string | null) {
  return useQuery<SessionItem[], AuthApiError>({
    queryKey: [...SESSIONS_QUERY_KEY, currentSessionId],
    enabled: currentSessionId !== null,
    queryFn: async () => {
      const { data, error } = await authClient.listSessions()
      throwIfAuthError(error)
      return (data ?? []).map((s) => ({
        id: s.id,
        token: s.token,
        userAgent: s.userAgent ?? null,
        ipAddress: s.ipAddress ?? null,
        updatedAt: new Date(s.updatedAt),
      }))
    },
  })
}

/** Tải lại danh sách sau mỗi lần thu hồi, kể cả khi lỗi (phiên có thể đã bị xóa ở nơi khác). */
function useInvalidateSessions() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY })
}

/** Đăng xuất một phiên khác theo token. */
export function useRevokeSession() {
  const invalidate = useInvalidateSessions()
  return useMutation<void, AuthApiError, string>({
    mutationKey: REVOKE_SESSION_KEY,
    mutationFn: async (token) => {
      const { error } = await authClient.revokeSession({ token })
      throwIfAuthError(error)
    },
    onSettled: invalidate,
  })
}

/** Token của các phiên đang được đăng xuất (mỗi dòng khóa nút riêng). */
export function usePendingRevokeTokens(): string[] {
  return useMutationState({
    filters: { mutationKey: REVOKE_SESSION_KEY, status: 'pending' },
    select: (mutation) => mutation.state.variables as string,
  })
}

/** Đăng xuất mọi phiên trừ phiên đang dùng. */
export function useRevokeOtherSessions() {
  const invalidate = useInvalidateSessions()
  return useMutation<void, AuthApiError, void>({
    mutationFn: async () => {
      const { error } = await authClient.revokeOtherSessions()
      throwIfAuthError(error)
    },
    onSettled: invalidate,
  })
}
