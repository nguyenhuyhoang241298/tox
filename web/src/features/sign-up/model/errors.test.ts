import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '@/shared/lib'
import { toSignUpErrorMessage } from './errors'

test('INVALID_NAME maps to the name field', () => {
  expect(toSignUpErrorMessage({ code: 'INVALID_NAME', status: 400 })).toEqual({
    field: 'name',
    message: 'Tên không hợp lệ.',
  })
})

test('unknown code falls back to the generic message', () => {
  expect(toSignUpErrorMessage({ code: 'WHATEVER', status: 400 })).toEqual({
    field: null,
    message: 'Không tạo được tài khoản. Vui lòng thử lại.',
  })
})

test.each(['toString', 'constructor', '__proto__'])(
  'prototype key %s as code falls back to the generic message',
  (code) => {
    expect(toSignUpErrorMessage({ code, status: 400 })).toEqual({
      field: null,
      message: 'Không tạo được tài khoản. Vui lòng thử lại.',
    })
  },
)

test.each([
  [{ status: 403, code: 'VERIFICATION_FAILED' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 500, code: 'UNKNOWN_ERROR' }, CAPTCHA_UNAVAILABLE_MESSAGE],
])('captcha error %o is a form-level message', (err, message) => {
  expect(toSignUpErrorMessage(err)).toEqual({ field: null, message })
})
