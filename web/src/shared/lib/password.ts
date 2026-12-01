import { z } from 'zod'

/** Độ dài mật khẩu mới; dùng chung cho đăng ký và đặt lại mật khẩu. */
export const newPasswordSchema = z
  .string()
  .min(12, 'Mật khẩu cần ít nhất 12 ký tự')
  .max(128, 'Mật khẩu tối đa 128 ký tự')

/** Câu tiếng Việt cho các mã lỗi chính sách mật khẩu của server (đăng ký, đặt lại). */
export const PASSWORD_ERROR_MESSAGES: Partial<Record<string, string>> = {
  PASSWORD_TOO_SHORT: 'Mật khẩu cần ít nhất 12 ký tự.',
  PASSWORD_TOO_LONG: 'Mật khẩu tối đa 128 ký tự.',
  PASSWORD_TOO_COMMON:
    'Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết.',
  PASSWORD_CONTAINS_BLOCKED_WORD: 'Mật khẩu không nên chứa "TOX" hoặc "TOEIC".',
  PASSWORD_MATCHES_EMAIL: 'Mật khẩu không được giống email.',
  PASSWORD_COMPROMISED:
    'Mật khẩu này đã bị lộ trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác.',
}
