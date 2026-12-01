import { toAuthErrorMessage } from '@/shared/lib'

/** Lỗi xin link đặt lại -> câu tiếng Việt (429 dùng câu chung của shared). */
export function toForgotPasswordError(err: unknown): string {
  return toAuthErrorMessage(
    err,
    'Không gửi được link đặt lại. Vui lòng thử lại.',
  )
}
