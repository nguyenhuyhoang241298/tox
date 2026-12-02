import {
  isRateLimited,
  toCaptchaErrorMessage,
  RATE_LIMITED_MESSAGE,
  type AuthApiError,
} from '@/shared/lib'

export type SignInErrorView =
  | { kind: 'unverified' }
  | { kind: 'locked'; minutes: number }
  | { kind: 'message'; message: string }

const GENERIC = 'Email hoặc mật khẩu không đúng.'
const NETWORK = 'Không kết nối được. Vui lòng thử lại.'

/** Số giây chờ hợp lệ (số hữu hạn > 0); thiếu hoặc sai kiểu thì coi là 1. */
function retryAfterSeconds(err: unknown): number {
  const { retryAfter } = (err ?? {}) as { retryAfter?: unknown }
  return typeof retryAfter === 'number' &&
    Number.isFinite(retryAfter) &&
    retryAfter > 0
    ? retryAfter
    : 1
}

/** Câu báo tài khoản đang bị khóa tạm. */
export function lockedMessage(minutes: number): string {
  return `Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Thử lại sau ${minutes} phút hoặc đặt lại mật khẩu.`
}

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
  const captchaMessage = toCaptchaErrorMessage(err)
  if (captchaMessage) return { kind: 'message', message: captchaMessage }
  if ((err as AuthApiError).code === 'EMAIL_NOT_VERIFIED')
    return { kind: 'unverified' }
  if (isRateLimited(err)) {
    const { code } = err as AuthApiError
    const seconds = retryAfterSeconds(err)
    if (code === 'ACCOUNT_LOCKED')
      return { kind: 'locked', minutes: Math.max(1, Math.ceil(seconds / 60)) }
    if (code === 'SIGN_IN_THROTTLED')
      return {
        kind: 'message',
        message: `Bạn nhập sai nhiều lần. Vui lòng chờ ${Math.ceil(seconds)} giây rồi thử lại.`,
      }
    return { kind: 'message', message: RATE_LIMITED_MESSAGE }
  }
  return { kind: 'message', message: GENERIC }
}
