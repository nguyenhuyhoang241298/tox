import {
  isRateLimited,
  PASSWORD_ERROR_MESSAGES,
  RATE_LIMITED_MESSAGE,
  type AuthApiError,
} from '@/shared/lib'

export type ResetPasswordError =
  | { kind: 'token' }
  | { kind: 'field'; message: string }
  | { kind: 'form'; message: string }

/** Lỗi đặt lại mật khẩu -> link hỏng (token), lỗi ở ô mật khẩu (field) hoặc lỗi chung (form). */
export function toResetPasswordError(err: unknown): ResetPasswordError {
  const code = ((err ?? {}) as Partial<AuthApiError>).code
  if (code === 'INVALID_TOKEN') return { kind: 'token' }
  // `hasOwn`: mã trùng khóa của prototype ("toString"...) không được coi là thông điệp
  const fieldMessage =
    code && Object.hasOwn(PASSWORD_ERROR_MESSAGES, code)
      ? PASSWORD_ERROR_MESSAGES[code]
      : undefined
  if (fieldMessage) return { kind: 'field', message: fieldMessage }
  if (isRateLimited(err)) return { kind: 'form', message: RATE_LIMITED_MESSAGE }
  return { kind: 'form', message: 'Không đặt được mật khẩu. Vui lòng thử lại.' }
}
