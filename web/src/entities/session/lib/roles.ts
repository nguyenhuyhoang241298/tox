/** Vai trò tài khoản, khớp backend (`backend/src/api/auth/roles.ts`, cột `user.role`). */
export const USER_ROLES = ['student', 'editor', 'reviewer', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

/** Được vào trang quản trị đề thi (soạn, duyệt, quản trị). */
export const CONTENT_ROLES: readonly UserRole[] = [
  'editor',
  'reviewer',
  'admin',
]
/** Được duyệt và xuất bản đề. */
export const REVIEW_ROLES: readonly UserRole[] = ['reviewer', 'admin']
/** Được xóa đề, trả đề đã xuất bản về nháp. */
export const ADMIN_ROLES: readonly UserRole[] = ['admin']

/** Giá trị lạ hoặc thiếu (session cũ trước khi có cột role) coi là học viên: không mở thêm quyền nào. */
export function toUserRole(value: unknown): UserRole {
  return (USER_ROLES as readonly unknown[]).includes(value)
    ? (value as UserRole)
    : 'student'
}

export function hasRole(
  user: { role: UserRole } | null | undefined,
  allowed: readonly UserRole[],
): boolean {
  return user ? allowed.includes(user.role) : false
}
