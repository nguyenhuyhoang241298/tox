import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import {
  isSessionNotFresh,
  LINK_FAILED_MESSAGE,
  ONLY_SIGN_IN_METHOD_MESSAGE,
  toLinkErrorMessage,
  toUnlinkErrorMessage,
  UNLINK_FAILED_MESSAGE,
} from './messages'

test.each([
  [
    'email_does_not_match',
    'Email Google khác email tài khoản TOX. Hãy chọn tài khoản Google dùng cùng email.',
  ],
  [
    'account_already_linked_to_different_user',
    'Tài khoản Google này đã gắn với một tài khoản TOX khác.',
  ],
  [
    'unable_to_link_account',
    'Không liên kết được. Google cần xác nhận email của bạn đã được xác minh.',
  ],
  ['access_denied', 'Bạn đã dừng liên kết Google.'],
])('link error %s has its own message', (code, message) => {
  expect(toLinkErrorMessage(code)).toBe(message)
})

test.each(['state_mismatch', '', '__proto__', 'toString'])(
  'unknown link error %j gets the generic message',
  (code) => {
    expect(toLinkErrorMessage(code)).toBe(
      'Không liên kết được Google. Vui lòng thử lại.',
    )
    expect(LINK_FAILED_MESSAGE).toBe(
      'Không liên kết được Google. Vui lòng thử lại.',
    )
  },
)

test('unlink: 429 uses the shared rate-limit message', () => {
  expect(toUnlinkErrorMessage({ status: 429 })).toBe(RATE_LIMITED_MESSAGE)
})

test('unlink: last sign-in method has its own message', () => {
  expect(
    toUnlinkErrorMessage({
      status: 400,
      code: 'FAILED_TO_UNLINK_LAST_ACCOUNT',
    }),
  ).toBe('Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được.')
  expect(ONLY_SIGN_IN_METHOD_MESSAGE).toBe(
    'Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được.',
  )
})

test('unlink: other errors get the generic message', () => {
  expect(toUnlinkErrorMessage({ status: 500 })).toBe(
    'Không hủy liên kết được. Vui lòng thử lại.',
  )
  expect(UNLINK_FAILED_MESSAGE).toBe(
    'Không hủy liên kết được. Vui lòng thử lại.',
  )
})

test('isSessionNotFresh only for code SESSION_NOT_FRESH', () => {
  expect(isSessionNotFresh({ status: 403, code: 'SESSION_NOT_FRESH' })).toBe(
    true,
  )
  expect(isSessionNotFresh({ status: 403, code: 'OTHER' })).toBe(false)
  expect(isSessionNotFresh(null)).toBe(false)
})
