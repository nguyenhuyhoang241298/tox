import type { AuthApiError } from './auth-api'

/** Trình duyệt có WebAuthn (tạo và dùng passkey). */
export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function'
  )
}

// Mã lỗi client passkey của Better Auth khi người dùng đóng/hủy hộp thoại của trình duyệt (NotAllowedError,
// AbortError): ERROR_CEREMONY_ABORTED, ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY (lỗi trình duyệt chuyển thẳng),
// AUTH_CANCELLED (khi đăng nhập).
const CANCEL_CODES: ReadonlySet<string> = new Set([
  'ERROR_CEREMONY_ABORTED',
  'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
  'AUTH_CANCELLED',
])

/** Người dùng tự hủy hộp thoại passkey: không báo lỗi gì. */
export function isPasskeyCancel(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const { code } = err as Partial<AuthApiError>
  return typeof code === 'string' && CANCEL_CODES.has(code)
}

/** Máy có authenticator tích hợp (vân tay, khuôn mặt, khóa màn hình); `false` khi không hỗ trợ hoặc kiểm tra lỗi. */
export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}
