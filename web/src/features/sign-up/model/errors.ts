import {
  PASSWORD_ERROR_MESSAGES,
  isRateLimited,
  RATE_LIMITED_MESSAGE,
  toCaptchaErrorMessage,
  type AuthApiError,
} from '@/shared/lib'

export interface SignUpErrorMessage {
  field: 'name' | 'password' | 'email' | null
  message: string
}

const BY_CODE: Partial<Record<string, SignUpErrorMessage>> = {
  INVALID_NAME: { field: 'name', message: 'Tên không hợp lệ.' },
  ...Object.fromEntries(
    Object.entries(PASSWORD_ERROR_MESSAGES).map(([code, message]) => [
      code,
      { field: 'password', message },
    ]),
  ),
  INVALID_EMAIL: { field: 'email', message: 'Email không hợp lệ.' },
}

const RATE_LIMITED: SignUpErrorMessage = {
  field: null,
  message: RATE_LIMITED_MESSAGE,
}
const GENERIC: SignUpErrorMessage = {
  field: null,
  message: 'Không tạo được tài khoản. Vui lòng thử lại.',
}

/** Maps a server (or network) failure to a Vietnamese message and the field it belongs to. */
export function toSignUpErrorMessage(err: unknown): SignUpErrorMessage {
  const { code } = (err ?? {}) as Partial<AuthApiError>
  // `hasOwn`: mã trùng khóa của prototype ("toString"...) không được coi là thông điệp
  const byCode =
    code && Object.hasOwn(BY_CODE, code) ? BY_CODE[code] : undefined
  if (byCode) return byCode
  const captchaMessage = toCaptchaErrorMessage(err)
  if (captchaMessage) return { field: null, message: captchaMessage }
  if (isRateLimited(err)) return RATE_LIMITED
  return GENERIC
}
