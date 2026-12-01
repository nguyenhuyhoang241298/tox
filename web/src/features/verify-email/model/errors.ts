import { RATE_LIMITED_MESSAGE, type AuthApiError } from '@/shared/lib'

export type VerifyFailure =
  | { kind: 'invalid-password'; message: string }
  | { kind: 'token'; message: string }
  | { kind: 'general'; message: string }

/** Maps a failed verify request to what the panel should do about it. */
export function toVerifyFailure(err: unknown): VerifyFailure {
  const { code, status } = (err ?? {}) as Partial<AuthApiError>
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
