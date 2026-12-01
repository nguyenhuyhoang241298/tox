import { toResendMessage, toSignInError } from './errors'

const GENERIC = 'Email hoặc mật khẩu không đúng.'
const RATE_LIMITED = 'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.'
const NETWORK = 'Không kết nối được. Vui lòng thử lại.'

test('EMAIL_NOT_VERIFIED is its own kind', () => {
  expect(toSignInError({ code: 'EMAIL_NOT_VERIFIED', status: 403 })).toEqual({
    kind: 'unverified',
  })
})

test.each([
  [{ code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 }, GENERIC],
  [{ code: 'WHATEVER', status: 500 }, GENERIC],
  [{ status: 429 }, RATE_LIMITED],
  [{ status: 0 }, NETWORK],
  [undefined, NETWORK],
  [new TypeError('fetch failed'), NETWORK],
])('%o shows "%s"', (err, message) => {
  expect(toSignInError(err)).toEqual({ kind: 'message', message })
})

test('resend failures', () => {
  expect(toResendMessage({ status: 429 })).toBe(RATE_LIMITED)
  expect(toResendMessage({ status: 500 })).toBe(
    'Không gửi lại được. Vui lòng thử lại.',
  )
})
