import { toResetPasswordError } from './errors'

test('INVALID_TOKEN is a token error', () => {
  expect(toResetPasswordError({ status: 400, code: 'INVALID_TOKEN' })).toEqual({
    kind: 'token',
  })
})

test('password policy codes become field errors', () => {
  expect(
    toResetPasswordError({ status: 400, code: 'PASSWORD_COMPROMISED' }),
  ).toEqual({
    kind: 'field',
    message:
      'Mật khẩu này đã bị lộ trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác.',
  })
})

test('429 and unknown errors become form errors', () => {
  expect(toResetPasswordError({ status: 429 })).toEqual({
    kind: 'form',
    message: 'Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại.',
  })
  expect(toResetPasswordError({ status: 500 })).toEqual({
    kind: 'form',
    message: 'Không đặt được mật khẩu. Vui lòng thử lại.',
  })
  expect(toResetPasswordError(new Error('x'))).toEqual({
    kind: 'form',
    message: 'Không đặt được mật khẩu. Vui lòng thử lại.',
  })
})

test.each(['toString', 'constructor', '__proto__'])(
  'prototype key %s as code is not a password message',
  (code) => {
    expect(toResetPasswordError({ code, status: 400 })).toEqual({
      kind: 'form',
      message: 'Không đặt được mật khẩu. Vui lòng thử lại.',
    })
  },
)
