import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import {
  describeUserAgent,
  throwIfAuthError,
  usePendingVariables,
  type AuthApiError,
} from '@/shared/lib'

export const PASSKEYS_QUERY_KEY = ['auth', 'passkeys'] as const
const DELETE_PASSKEY_KEY = ['auth', 'delete-passkey'] as const

export type Passkey = {
  id: string
  name: string
  createdAt: Date
  /** Lần đăng nhập bằng passkey gần nhất (cột TOX thêm); `null` nếu chưa dùng. */
  lastUsedAt: Date | null
}

// Dòng `/passkey/list-user-passkeys`: ngày đến dưới dạng chuỗi JSON; `lastUsedAt` không có trong kiểu của plugin.
type PasskeyRow = {
  id: string
  name?: string | null
  createdAt: string | Date
  lastUsedAt?: string | Date | null
}

/** Passkey của người dùng, mới tạo lên đầu; khóa theo user. */
export function usePasskeysQuery(userId: string | null) {
  return useQuery<Passkey[], AuthApiError>({
    queryKey: [...PASSKEYS_QUERY_KEY, userId],
    enabled: userId !== null,
    queryFn: async () => {
      const { data, error } = await authClient.passkey.listUserPasskeys()
      throwIfAuthError(error)
      const rows = (data ?? []) as PasskeyRow[]
      return rows
        .map((row) => ({
          id: row.id,
          name: row.name ?? '',
          createdAt: new Date(row.createdAt),
          lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt) : null,
        }))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    },
  })
}

function useInvalidatePasskeys() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: PASSKEYS_QUERY_KEY })
}

/**
 * Tạo passkey trên thiết bị này (hộp thoại của trình duyệt), tên mặc định đọc từ user agent ("Chrome trên Windows").
 * Chỉ tải lại danh sách khi thành công: hủy hộp thoại không đổi gì.
 */
export function useAddPasskey() {
  const invalidate = useInvalidatePasskeys()
  return useMutation<void, AuthApiError, void>({
    mutationFn: async () => {
      const { error } = await authClient.passkey.addPasskey({
        name: describeUserAgent(navigator.userAgent).label,
      })
      throwIfAuthError(error)
    },
    onSuccess: invalidate,
  })
}

/** Đổi tên passkey (`name` đã trim). */
export function useRenamePasskey() {
  const invalidate = useInvalidatePasskeys()
  return useMutation<void, AuthApiError, { id: string; name: string }>({
    mutationFn: async ({ id, name }) => {
      const { error } = await authClient.passkey.updatePasskey({ id, name })
      throwIfAuthError(error)
    },
    onSettled: invalidate,
  })
}

/** Xóa passkey theo id; tải lại danh sách kể cả khi lỗi (có thể đã bị xóa ở nơi khác). */
export function useDeletePasskey() {
  const invalidate = useInvalidatePasskeys()
  return useMutation<void, AuthApiError, string>({
    mutationKey: DELETE_PASSKEY_KEY,
    mutationFn: async (id) => {
      const { error } = await authClient.passkey.deletePasskey({ id })
      throwIfAuthError(error)
    },
    onSettled: invalidate,
  })
}

/** Id các passkey đang được xóa (mỗi dòng khóa nút riêng). */
export function usePendingDeleteIds(): string[] {
  return usePendingVariables<string>(DELETE_PASSKEY_KEY)
}
