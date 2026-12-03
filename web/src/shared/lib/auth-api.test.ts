import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
  captchaHeaders,
  isSessionNotFresh,
  toAuthErrorMessage,
  toCaptchaErrorMessage,
  RATE_LIMITED_MESSAGE,
  throwIfAuthError,
  toResendErrorMessage,
} from './auth-api'

test('resend 429 shows the rate-limit message', () => {
  expect(toResendErrorMessage({ status: 429 })).toBe(RATE_LIMITED_MESSAGE)
  expect(RATE_LIMITED_MESSAGE).toBe(
    'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  )
})

test.each([{ status: 500 }, undefined, new TypeError('fetch failed')])(
  'other resend failures (%o) ask to try again',
  (err) => {
    expect(toResendErrorMessage(err)).toBe(
      'Không gửi lại được. Vui lòng thử lại.',
    )
  },
)

test('throwIfAuthError forwards a numeric retryAfter', () => {
  expect(() =>
    throwIfAuthError({ code: 'ACCOUNT_LOCKED', status: 429, retryAfter: 900 }),
  ).toThrow(expect.objectContaining({ retryAfter: 900 }))
})

test.each(['abc', undefined, null])(
  'throwIfAuthError drops a non-numeric retryAfter (%o)',
  (retryAfter) => {
    let thrown: unknown
    try {
      throwIfAuthError({ status: 429, retryAfter } as never)
    } catch (err) {
      thrown = err
    }
    expect(thrown).toEqual({ code: undefined, status: 429 })
    expect(thrown).not.toHaveProperty('retryAfter')
  },
)

test('captcha messages are the agreed Vietnamese copy', () => {
  expect(CAPTCHA_FAILED_MESSAGE).toBe(
    'Không xác minh được bạn không phải robot. Vui lòng thử lại.',
  )
  expect(CAPTCHA_UNAVAILABLE_MESSAGE).toBe(
    'Không kiểm tra bảo mật được lúc này. Vui lòng thử lại sau.',
  )
})

test.each([
  [{ status: 400, code: 'MISSING_RESPONSE' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 403, code: 'VERIFICATION_FAILED' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 500, code: 'UNKNOWN_ERROR' }, CAPTCHA_UNAVAILABLE_MESSAGE],
  [{ status: 500, code: 'INTERNAL_SERVER_ERROR' }, null],
  [{ status: 429 }, null],
  [undefined, null],
])('toCaptchaErrorMessage(%o) is %s', (err, message) => {
  expect(toCaptchaErrorMessage(err)).toBe(message)
})

test('toAuthErrorMessage prefers the captcha message over the fallback', () => {
  expect(
    toAuthErrorMessage({ status: 403, code: 'VERIFICATION_FAILED' }, 'khác'),
  ).toBe(CAPTCHA_FAILED_MESSAGE)
})

test('captchaHeaders puts the token in x-captcha-response', () => {
  expect(captchaHeaders('tok')).toEqual({ 'x-captcha-response': 'tok' })
})

test('isSessionNotFresh only for code SESSION_NOT_FRESH', () => {
  expect(isSessionNotFresh({ status: 403, code: 'SESSION_NOT_FRESH' })).toBe(
    true,
  )
  expect(isSessionNotFresh({ status: 403, code: 'OTHER' })).toBe(false)
  expect(isSessionNotFresh(null)).toBe(false)
})
