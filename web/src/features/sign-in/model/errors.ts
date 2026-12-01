export interface SignInError {
  code?: string
  status: number
}

export type SignInErrorView =
  { kind: 'unverified' } | { kind: 'message'; message: string }

const GENERIC = 'Email hoặc mật khẩu không đúng.'
const RATE_LIMITED = 'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'
const NETWORK = 'Không kết nối được. Vui lòng thử lại.'

function statusOf(err: unknown): number | undefined {
  const { status } = (err ?? {}) as Partial<SignInError>
  return typeof status === 'number' && status > 0 ? status : undefined
}

/**
 * Lỗi đăng nhập -> cách hiển thị. Mọi lỗi từ server (trừ 429 và chưa xác minh) đều thành một câu chung,
 * không cho biết email có tồn tại hay không.
 */
export function toSignInError(err: unknown): SignInErrorView {
  const status = statusOf(err)
  if (status === undefined) return { kind: 'message', message: NETWORK }
  if ((err as SignInError).code === 'EMAIL_NOT_VERIFIED')
    return { kind: 'unverified' }
  if (status === 429) return { kind: 'message', message: RATE_LIMITED }
  return { kind: 'message', message: GENERIC }
}

/** Lỗi khi gửi lại link xác minh. */
export function toResendMessage(err: unknown): string {
  return statusOf(err) === 429
    ? RATE_LIMITED
    : 'Không gửi lại được. Vui lòng thử lại.'
}
