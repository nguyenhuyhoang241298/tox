import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'

export const LINKED_ACCOUNTS_QUERY_KEY = ['auth', 'accounts'] as const

export type LinkedAccounts = {
  /** Tài khoản Google đã liên kết (`accountId` là id dòng `account`, dùng để hủy), hoặc `null`. */
  google: { accountId: string } | null
  /** Có mật khẩu (tài khoản `credential`): chỉ khi đó mới hủy liên kết Google được. */
  hasPassword: boolean
}

/** Các cách đăng nhập của người dùng (endpoint `/list-accounts` của Better Auth), khóa theo user. */
export function useLinkedAccountsQuery(userId: string | null) {
  return useQuery<LinkedAccounts, AuthApiError>({
    queryKey: [...LINKED_ACCOUNTS_QUERY_KEY, userId],
    enabled: userId !== null,
    queryFn: async () => {
      const { data, error } = await authClient.listAccounts()
      throwIfAuthError(error)
      const accounts = data ?? []
      const google = accounts.find((a) => a.providerId === 'google')
      return {
        google: google ? { accountId: google.id } : null,
        hasPassword: accounts.some((a) => a.providerId === 'credential'),
      }
    },
  })
}

/**
 * Bắt đầu liên kết Google; client Better Auth tự chuyển trang tới Google khi thành công. Google chuyển về
 * `/settings/security?linked=google` hoặc `/settings/security?error=<mã>`. URL tuyệt đối của web (local API khác origin).
 */
export function useLinkGoogle() {
  return useMutation<void, AuthApiError, void>({
    mutationFn: async () => {
      const page = `${window.location.origin}/settings/security`
      const { error } = await authClient.linkSocial({
        provider: 'google',
        callbackURL: `${page}?linked=google`,
        errorCallbackURL: page,
      })
      throwIfAuthError(error)
    },
  })
}

/** Hủy liên kết theo id dòng `account`; tải lại danh sách kể cả khi lỗi. */
export function useUnlinkGoogle() {
  const queryClient = useQueryClient()
  return useMutation<void, AuthApiError, string>({
    mutationFn: async (accountId) => {
      const { error } = await authClient.unlinkAccount({ accountId })
      throwIfAuthError(error)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: LINKED_ACCOUNTS_QUERY_KEY }),
  })
}
