import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import { throwIfAuthError, type AuthApiError } from '@/shared/lib'
import { toUserRole, type UserRole } from '../lib/roles'

export type SessionUser = {
  id: string
  name: string
  email: string
  /** Hiện bong bóng chat AI? Session cũ chưa có trường này thì coi như bật (mặc định của backend). */
  aiChatEnabled: boolean
  /** Vai trò; session cũ chưa có trường này là học viên. */
  role: UserRole
}

export function useSession(): {
  user: SessionUser | null
  /** Id của phiên đang dùng (để đánh dấu "Thiết bị này" trong danh sách phiên). */
  sessionId: string | null
  /** Lúc tạo phiên đang dùng (phiên "fresh" trong 10 phút đầu), hoặc `null` khi chưa đăng nhập. */
  sessionCreatedAt: Date | null
  isPending: boolean
  refetch: () => Promise<void>
} {
  const { data, isPending, refetch } = authClient.useSession()
  const user = data?.user
  return {
    user: user
      ? {
          id: user.id,
          name: user.name,
          email: user.email,
          aiChatEnabled: user.aiChatEnabled ?? true,
          role: toUserRole(user.role),
        }
      : null,
    sessionId: data?.session.id ?? null,
    sessionCreatedAt: data ? new Date(data.session.createdAt) : null,
    isPending,
    refetch: async () => {
      await refetch()
    },
  }
}

/** Đăng xuất; dùng `isPending` để khóa nút trong lúc gọi API. */
export function useSignOut() {
  return useMutation<void, AuthApiError>({
    mutationFn: async () => {
      const { error } = await authClient.signOut()
      throwIfAuthError(error)
    },
  })
}
