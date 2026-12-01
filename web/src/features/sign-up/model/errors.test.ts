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
