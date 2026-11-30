export interface VerifyEmailError {
  code?: string
  status: number
}

export const RATE_LIMITED_MESSAGE =
  'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'

export type VerifyFailure =
  | { kind: 'invalid-password'; message: string }
  | { kind: 'token'; message: string }
  | { kind: 'general'; message: string }

/** Maps a failed verify request to what the panel should do about it. */
export function toVerifyFailure(err: unknown): VerifyFailure {
  const { code, status } = (err ?? {}) as Partial<VerifyEmailError>
  if (code === 'INVALID_PASSWORD')
    return {
      kind: 'invalid-password',
      message:
        'Mật khẩu không đúng. Nếu bạn đã đăng ký lại, hãy dùng link trong email mới nhất.',
    }
  if (code === 'TOKEN_EXPIRED' || code === 'INVALID_TOKEN')
    return { kind: 'token', message: 'Link đã hết hạn hoặc không hợp lệ.' }
  if (status === 429) return { kind: 'general', message: RATE_LIMITED_MESSAGE }
  return {
    kind: 'general',
    message: 'Không kích hoạt được tài khoản. Vui lòng thử lại.',
  }
}

/** Message for a failed "resend verification email" request. */
export function toResendErrorMessage(err: unknown): string {
  const { status } = (err ?? {}) as Partial<VerifyEmailError>
  return status === 429
    ? RATE_LIMITED_MESSAGE
    : 'Không gửi lại được. Vui lòng thử lại.'
}
