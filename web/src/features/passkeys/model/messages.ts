import {
  isPasskeyCancel,
  isRateLimited,
  RATE_LIMITED_MESSAGE,
  type AuthApiError,
} from '@/shared/lib'

// Câu báo cho khối "Passkey" trong Cài đặt › Bảo mật (AUTH-41).

export const ADDED_MESSAGE = 'Đã thêm passkey.'
export const RENAMED_MESSAGE = 'Đã đổi tên passkey.'
export const DELETED_MESSAGE = 'Đã xóa passkey.'
export const ALREADY_REGISTERED_MESSAGE = 'Thiết bị này đã có passkey cho TOX.'
export const ADD_FAILED_MESSAGE = 'Không tạo được passkey. Vui lòng thử lại.'
export const RENAME_FAILED_MESSAGE = 'Không đổi được tên. Vui lòng thử lại.'
export const DELETE_FAILED_MESSAGE = 'Không xóa được passkey. Vui lòng thử lại.'
export const INVALID_NAME_MESSAGE = 'Tên passkey từ 1 đến 50 ký tự.'

const NAME_MAX_LENGTH = 50
const CONTROL_CHAR = /\p{Cc}/u

const codeOf = (err: unknown) => (err as Partial<AuthApiError> | null)?.code

// Không dùng `toAuthErrorMessage`: endpoint passkey không có CAPTCHA, còn client passkey trả `UNKNOWN_ERROR` cho lỗi
// trình duyệt, trùng mã lỗi CAPTCHA "không kiểm tra bảo mật được".
const orRateLimited = (err: unknown, fallback: string) =>
  isRateLimited(err) ? RATE_LIMITED_MESSAGE : fallback

/** Câu báo khi thêm passkey thất bại; `null` khi người dùng tự đóng hộp thoại (im lặng). */
export function toAddPasskeyErrorMessage(err: unknown): string | null {
  if (isPasskeyCancel(err)) return null
  if (codeOf(err) === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED')
    return ALREADY_REGISTERED_MESSAGE
  return orRateLimited(err, ADD_FAILED_MESSAGE)
}

export function toRenamePasskeyErrorMessage(err: unknown): string {
  if (codeOf(err) === 'INVALID_PASSKEY_NAME') return INVALID_NAME_MESSAGE
  return orRateLimited(err, RENAME_FAILED_MESSAGE)
}

export function toDeletePasskeyErrorMessage(err: unknown): string {
  return orRateLimited(err, DELETE_FAILED_MESSAGE)
}

/**
 * Kiểm tra tên như server (`INVALID_PASSKEY_NAME`): sau trim 1–50 ký tự (đếm theo đơn vị UTF-16, như `length`),
 * không có ký tự điều khiển. Trả câu lỗi hoặc `null`.
 */
export function validatePasskeyName(value: string): string | null {
  const name = value.trim()
  if (name.length < 1 || name.length > NAME_MAX_LENGTH)
    return INVALID_NAME_MESSAGE
  if (CONTROL_CHAR.test(name)) return INVALID_NAME_MESSAGE
  return null
}
