import { GOOGLE_GENERIC_ERROR, toGoogleErrorMessage } from './google-sign-in'

test.each([
  ['account_not_linked', 'Email này đã có tài khoản TOX.'],
  ['google_email_not_verified', 'Google chưa xác minh email này.'],
  ['email_not_verified', 'Google chưa xác minh email này.'],
  ['access_denied', 'Bạn đã hủy đăng nhập bằng Google.'],
])('%s has its own message', (code, start) => {
  expect(toGoogleErrorMessage(code).startsWith(start)).toBe(true)
})

test.each(['state_mismatch', 'invalid_code', '__proto__', 'constructor', ''])(
  '%s falls back to the generic message',
  (code) => {
    expect(toGoogleErrorMessage(code)).toBe(GOOGLE_GENERIC_ERROR)
  },
)
