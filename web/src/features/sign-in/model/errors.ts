import {
  isRateLimited,
  RATE_LIMITED_MESSAGE,
  type AuthApiError,
} from '@/shared/lib'

export type SignInErrorView =
  { kind: 'unverified' } | { kind: 'message'; message: string }

const GENERIC = 'Email hoặc mật khẩu không đúng.'
const NETWORK = 'Không kết nối được. Vui lòng thử lại.'

function statusOf(err: unknown): number | undefined {
  const { status } = (err ?? {}) as Partial<AuthApiError>
  return typeof status === 'number' && status > 0 ? status : undefined
}

/**
 * Lỗi đăng nhập -> cách hiển thị. Mọi lỗi từ server (trừ 429 và chưa xác minh) đều thành một câu chung,
 * không cho biết email có tồn tại hay không.
 */
export function toSignInError(err: unknown): SignInErrorView {
  const status = statusOf(err)
  if (status === undefined) return { kind: 'message', message: NETWORK }
  if ((err as AuthApiError).code === 'EMAIL_NOT_VERIFIED')
    return { kind: 'unverified' }
  if (isRateLimited(err))
    return { kind: 'message', message: RATE_LIMITED_MESSAGE }
  return { kind: 'message', message: GENERIC }
}
