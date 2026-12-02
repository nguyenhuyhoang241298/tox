import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@/shared/lib'
import { toSignInError } from './errors'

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

test.each([
  [900, 15],
  [61, 2],
  [undefined, 1],
])(
  'ACCOUNT_LOCKED with retryAfter %s is locked for %s minutes',
  (retryAfter, minutes) => {
    expect(
      toSignInError({ code: 'ACCOUNT_LOCKED', status: 429, retryAfter }),
    ).toEqual({ kind: 'locked', minutes })
  },
)

test.each([
  [4, 4],
  [undefined, 1],
  ['abc', 1],
  [0, 1],
])(
  'SIGN_IN_THROTTLED with retryAfter %s waits %s seconds',
  (retryAfter, seconds) => {
    expect(
      toSignInError({ code: 'SIGN_IN_THROTTLED', status: 429, retryAfter }),
    ).toEqual({
      kind: 'message',
      message: `Bạn nhập sai nhiều lần. Vui lòng chờ ${seconds} giây rồi thử lại.`,
    })
  },
)

test.each([
  [{ status: 403, code: 'VERIFICATION_FAILED' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 400, code: 'MISSING_RESPONSE' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 500, code: 'UNKNOWN_ERROR' }, CAPTCHA_UNAVAILABLE_MESSAGE],
])('captcha error %o shows "%s"', (err, message) => {
  expect(toSignInError(err)).toEqual({ kind: 'message', message })
})
