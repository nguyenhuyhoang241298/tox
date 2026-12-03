import { toGoogleErrorMessage } from './errors'

test.each([
  [
    'account_not_linked',
    'Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu.',
  ],
  [
    'google_email_not_verified',
    'Email Google của bạn chưa được xác minh. Hãy xác minh với Google hoặc đăng ký bằng email.',
  ],
  ['access_denied', 'Bạn đã hủy đăng nhập bằng Google.'],
])('%s has its own message', (code, message) => {
  expect(toGoogleErrorMessage(code)).toBe(message)
})

test.each(['state_mismatch', 'ACCOUNT_NOT_LINKED', ''])(
  'unknown code %j gets the generic message',
  (code) => {
    expect(toGoogleErrorMessage(code)).toBe(
      'Không đăng nhập được bằng Google. Vui lòng thử lại.',
    )
  },
)
