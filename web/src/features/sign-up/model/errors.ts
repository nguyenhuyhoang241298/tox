import { RATE_LIMITED_MESSAGE, type AuthApiError } from '@/shared/lib'

export interface SignUpErrorMessage {
  field: 'name' | 'password' | 'email' | null
  message: string
}

const BY_CODE: Partial<Record<string, SignUpErrorMessage>> = {
  INVALID_NAME: { field: 'name', message: 'Tên không hợp lệ.' },
  PASSWORD_TOO_SHORT: {
    field: 'password',
    message: 'Mật khẩu cần ít nhất 12 ký tự.',
  },
  PASSWORD_TOO_LONG: {
    field: 'password',
    message: 'Mật khẩu tối đa 128 ký tự.',
  },
  PASSWORD_TOO_COMMON: {
    field: 'password',
    message: 'Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết.',
  },
  PASSWORD_CONTAINS_BLOCKED_WORD: {
    field: 'password',
    message: 'Mật khẩu không nên chứa "TOX" hoặc "TOEIC".',
  },
  PASSWORD_MATCHES_EMAIL: {
    field: 'password',
    message: 'Mật khẩu không được giống email.',
  },
  PASSWORD_COMPROMISED: {
    field: 'password',
    message:
      'Mật khẩu này đã bị lộ trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác.',
  },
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
  const { code, status } = (err ?? {}) as Partial<AuthApiError>
  const byCode = code ? BY_CODE[code] : undefined
  if (byCode) return byCode
  if (status === 429) return RATE_LIMITED
  return GENERIC
}
