import { RATE_LIMITED_MESSAGE, toResendErrorMessage } from './auth-api'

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
