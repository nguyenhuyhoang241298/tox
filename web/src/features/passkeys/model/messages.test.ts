import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import {
  INVALID_NAME_MESSAGE,
  toAddPasskeyErrorMessage,
  toDeletePasskeyErrorMessage,
  toRenamePasskeyErrorMessage,
  validatePasskeyName,
} from './messages'

test.each([
  'ERROR_CEREMONY_ABORTED',
  'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
  'AUTH_CANCELLED',
])('add: closing the dialog (%s) is silent', (code) => {
  expect(toAddPasskeyErrorMessage({ status: 400, code })).toBeNull()
})

test('add: a passkey already on this device has its own message', () => {
  expect(
    toAddPasskeyErrorMessage({
      status: 400,
      code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED',
    }),
  ).toBe('Thiết bị này đã có passkey cho TOX.')
})

test('add: 429 uses the shared rate-limit message', () => {
  expect(toAddPasskeyErrorMessage({ status: 429 })).toBe(RATE_LIMITED_MESSAGE)
})

test('add: other errors get the generic message', () => {
  expect(toAddPasskeyErrorMessage({ status: 500, code: 'UNKNOWN_ERROR' })).toBe(
    'Không tạo được passkey. Vui lòng thử lại.',
  )
})

test('rename: server INVALID_PASSKEY_NAME, 429 and other errors', () => {
  expect(
    toRenamePasskeyErrorMessage({ status: 400, code: 'INVALID_PASSKEY_NAME' }),
  ).toBe('Tên passkey từ 1 đến 50 ký tự.')
  expect(toRenamePasskeyErrorMessage({ status: 429 })).toBe(
    RATE_LIMITED_MESSAGE,
  )
  expect(toRenamePasskeyErrorMessage({ status: 500 })).toBe(
    'Không đổi được tên. Vui lòng thử lại.',
  )
})

test('delete: 429 and other errors', () => {
  expect(toDeletePasskeyErrorMessage({ status: 429 })).toBe(
    RATE_LIMITED_MESSAGE,
  )
  expect(toDeletePasskeyErrorMessage({ status: 500 })).toBe(
    'Không xóa được passkey. Vui lòng thử lại.',
  )
})

test.each(['Laptop', '  Laptop  ', 'a', 'x'.repeat(50), 'Điện thoại của Lan'])(
  'name %j is valid',
  (name) => {
    expect(validatePasskeyName(name)).toBeNull()
  },
)

test.each(['', '   ', 'x'.repeat(51), 'Lap\ntop', 'Lap\u0000top'])(
  'name %j is invalid',
  (name) => {
    expect(validatePasskeyName(name)).toBe(INVALID_NAME_MESSAGE)
    expect(INVALID_NAME_MESSAGE).toBe('Tên passkey từ 1 đến 50 ký tự.')
  },
)

test('name length counts UTF-16 code units, like the server', () => {
  // 25 emoji = 50 code units: hợp lệ; 26 emoji = 52: không hợp lệ
  expect(validatePasskeyName('😀'.repeat(25))).toBeNull()
  expect(validatePasskeyName('😀'.repeat(26))).toBe(INVALID_NAME_MESSAGE)
})
