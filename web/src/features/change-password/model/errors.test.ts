import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import { toChangePasswordError } from './errors'

test('INVALID_PASSWORD points at the current password', () => {
  expect(
    toChangePasswordError({ status: 400, code: 'INVALID_PASSWORD' }),
  ).toEqual({
    kind: 'current',
    message: 'Mật khẩu hiện tại không đúng.',
  })
})

test('password policy codes point at the new password', () => {
  expect(
    toChangePasswordError({ status: 400, code: 'PASSWORD_TOO_COMMON' }),
  ).toEqual({
    kind: 'new',
    message: 'Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết.',
  })
})

test('a prototype key is not a password policy code', () => {
  expect(toChangePasswordError({ status: 400, code: 'toString' }).kind).toBe(
    'form',
  )
})

test.each([
  [61, 'Bạn nhập sai nhiều lần. Vui lòng thử lại sau 2 phút.'],
  [30, 'Bạn nhập sai nhiều lần. Vui lòng thử lại sau 1 phút.'],
  [900, 'Bạn nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.'],
])('CHANGE_PASSWORD_THROTTLED with retryAfter %i', (retryAfter, message) => {
  expect(
    toChangePasswordError({
      status: 429,
      code: 'CHANGE_PASSWORD_THROTTLED',
      retryAfter,
    }),
  ).toEqual({ kind: 'form', message, forgotLink: true })
})

test('CHANGE_PASSWORD_THROTTLED without retryAfter', () => {
  expect(
    toChangePasswordError({ status: 429, code: 'CHANGE_PASSWORD_THROTTLED' }),
  ).toEqual({
    kind: 'form',
    message: 'Bạn nhập sai nhiều lần. Vui lòng thử lại sau.',
    forgotLink: true,
  })
})

test('other 429 uses the rate limited message', () => {
  expect(toChangePasswordError({ status: 429 })).toEqual({
    kind: 'form',
    message: RATE_LIMITED_MESSAGE,
  })
})

test('401 means the session is gone', () => {
  expect(toChangePasswordError({ status: 401 })).toEqual({ kind: 'session' })
})

test('anything else is a generic form error', () => {
  expect(toChangePasswordError(new Error('network'))).toEqual({
    kind: 'form',
    message: 'Không đổi được mật khẩu. Vui lòng thử lại.',
  })
})
