// Mã lỗi Better Auth gắn vào /login?error=… khi đăng nhập Google thất bại (docs/architecture/auth.md mục 4.3).
// Chỉ hiện câu đã dịch; không bao giờ hiện error_description (tiếng Anh, lấy từ URL).
const MESSAGES: Record<string, string> = {
  account_not_linked:
    'Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu.',
  google_email_not_verified:
    'Email Google của bạn chưa được xác minh. Hãy xác minh với Google hoặc đăng ký bằng email.',
  access_denied: 'Bạn đã hủy đăng nhập bằng Google.',
}

export const GOOGLE_SIGN_IN_FAILED_MESSAGE =
  'Không đăng nhập được bằng Google. Vui lòng thử lại.'

export function toGoogleErrorMessage(code: string): string {
  return (
    (Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : undefined) ??
    GOOGLE_SIGN_IN_FAILED_MESSAGE
  )
}
