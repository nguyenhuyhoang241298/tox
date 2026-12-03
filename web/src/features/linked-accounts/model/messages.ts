import { toAuthErrorMessage, type AuthApiError } from '@/shared/lib'

// Câu báo cho khối "Tài khoản liên kết" (AUTH-33). Mã lỗi liên kết đến từ `?error=` khi Google chuyển về; không bao giờ
// hiện error_description (tiếng Anh, lấy từ URL).

export const LINK_FAILED_MESSAGE =
  'Không liên kết được Google. Vui lòng thử lại.'
export const UNLINK_FAILED_MESSAGE =
  'Không hủy liên kết được. Vui lòng thử lại.'
export const ONLY_SIGN_IN_METHOD_MESSAGE =
  'Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được.'
export const REAUTH_MESSAGE = 'Vì an toàn, hãy đăng nhập lại để tiếp tục.'
export const LINKED_MESSAGE = 'Đã liên kết Google.'
export const UNLINKED_MESSAGE = 'Đã hủy liên kết Google.'

const LINK_ERRORS: Record<string, string> = {
  email_does_not_match:
    'Email Google khác email tài khoản TOX. Hãy chọn tài khoản Google dùng cùng email.',
  account_already_linked_to_different_user:
    'Tài khoản Google này đã gắn với một tài khoản TOX khác.',
  unable_to_link_account:
    'Không liên kết được. Google cần xác nhận email của bạn đã được xác minh.',
  access_denied: 'Bạn đã dừng liên kết Google.',
}

/** Câu báo cho mã lỗi Better Auth gắn vào URL khi liên kết Google thất bại. */
export function toLinkErrorMessage(code: string): string {
  return Object.hasOwn(LINK_ERRORS, code)
    ? (LINK_ERRORS[code] as string)
    : LINK_FAILED_MESSAGE
}

/** Câu báo khi hủy liên kết thất bại (429 dùng câu chung của auth). */
export function toUnlinkErrorMessage(err: unknown): string {
  if (
    (err as Partial<AuthApiError> | null)?.code ===
    'FAILED_TO_UNLINK_LAST_ACCOUNT'
  )
    return ONLY_SIGN_IN_METHOD_MESSAGE
  return toAuthErrorMessage(err, UNLINK_FAILED_MESSAGE)
}

/** Server từ chối vì phiên tạo từ 10 phút trở lên (403 `SESSION_NOT_FRESH`): phải đăng nhập lại. */
export function isSessionNotFresh(err: unknown): boolean {
  return (err as Partial<AuthApiError> | null)?.code === 'SESSION_NOT_FRESH'
}
