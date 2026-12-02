import { useMutation } from '@tanstack/react-query'
import { authClient } from '@/shared/api'
import {
  RATE_LIMITED_MESSAGE,
  throwIfAuthError,
  type AuthApiError,
} from '../auth-api'

/** Đích sau khi Google trả về: URL tuyệt đối cùng origin với web (server chỉ nhận origin tin cậy). */
export interface GoogleSignInTarget {
  /** Đường dẫn nội bộ khi đăng nhập thành công (đã qua `safeRedirect`). */
  callbackPath: string
  /** Đường dẫn nội bộ khi lỗi; server thêm `?error=<mã>`, đọc bằng `useOAuthError`. */
  errorPath: string
}

/**
 * Bắt đầu đăng nhập bằng Google. Thành công thì Better Auth client tự chuyển trang tới Google, nên sau khi
 * mutation thành công trang đang rời đi: giữ nút khóa bằng `isPending || isSuccess`.
 */
export function useGoogleSignIn() {
  return useMutation<void, AuthApiError, GoogleSignInTarget>({
    mutationFn: async ({ callbackPath, errorPath }) => {
      const { origin } = window.location
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: origin + callbackPath,
        errorCallbackURL: origin + errorPath,
      })
      throwIfAuthError(error)
    },
  })
}

export const GOOGLE_SIGN_IN_LABEL = 'Tiếp tục với Google'
export const GOOGLE_REDIRECTING_LABEL = 'Đang chuyển tới Google…'

/** Câu báo khi không bắt đầu được luồng Google (lỗi mạng, 429…). */
export function toGoogleStartErrorMessage(err: unknown): string {
  return (err as Partial<AuthApiError> | null)?.status === 429
    ? RATE_LIMITED_MESSAGE
    : 'Không kết nối được tới Google. Vui lòng thử lại.'
}

const GOOGLE_EMAIL_NOT_VERIFIED =
  'Google chưa xác minh email này. Hãy đăng ký bằng email và mật khẩu.'

/** Mã lỗi server gửi về qua `?error=` sau khi Google chuyển hướng lại (docs/architecture/auth.md mục 4). */
export const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  account_not_linked:
    'Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu (hoặc dùng Quên mật khẩu).',
  google_email_not_verified: GOOGLE_EMAIL_NOT_VERIFIED,
  email_not_verified: GOOGLE_EMAIL_NOT_VERIFIED,
  access_denied: 'Bạn đã hủy đăng nhập bằng Google.',
}

export const GOOGLE_GENERIC_ERROR =
  'Không đăng nhập được bằng Google. Vui lòng thử lại.'

/** Mã lỗi callback -> câu tiếng Việt; mã lạ thì câu chung (không hiện mã thô cho người dùng). */
export function toGoogleErrorMessage(code: string): string {
  return Object.hasOwn(GOOGLE_ERROR_MESSAGES, code)
    ? (GOOGLE_ERROR_MESSAGES[code] ?? GOOGLE_GENERIC_ERROR)
    : GOOGLE_GENERIC_ERROR
}
