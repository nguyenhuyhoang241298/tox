import {
  isRateLimited,
  PASSWORD_ERROR_MESSAGES,
  RATE_LIMITED_MESSAGE,
  type AuthApiError,
} from '@/shared/lib'

export type ChangePasswordError =
  | { kind: 'current'; message: string }
  | { kind: 'new'; message: string }
  | { kind: 'form'; message: string; forgotLink?: boolean }
  | { kind: 'session' }

/** Lỗi đổi mật khẩu -> ô mật khẩu hiện tại, ô mật khẩu mới, lỗi chung của form, hoặc phiên đã hết. */
export function toChangePasswordError(err: unknown): ChangePasswordError {
  const { code, status, retryAfter } = (err ?? {}) as Partial<AuthApiError>
  if (code === 'INVALID_PASSWORD')
    return { kind: 'current', message: 'Mật khẩu hiện tại không đúng.' }
  // `hasOwn`: mã trùng khóa của prototype ("toString"...) không được coi là thông điệp
  const newMessage =
    code && Object.hasOwn(PASSWORD_ERROR_MESSAGES, code)
      ? PASSWORD_ERROR_MESSAGES[code]
      : undefined
  if (newMessage) return { kind: 'new', message: newMessage }
  if (code === 'CHANGE_PASSWORD_THROTTLED') {
    const wait =
      typeof retryAfter === 'number'
        ? ` ${Math.max(1, Math.ceil(retryAfter / 60))} phút`
        : ''
    return {
      kind: 'form',
      message: `Bạn nhập sai nhiều lần. Vui lòng thử lại sau${wait}.`,
      forgotLink: true,
    }
  }
  if (isRateLimited(err)) return { kind: 'form', message: RATE_LIMITED_MESSAGE }
  if (status === 401) return { kind: 'session' }
  return { kind: 'form', message: 'Không đổi được mật khẩu. Vui lòng thử lại.' }
}
