import {
  dismissPrivacyNotice,
  isPrivacyNoticeDismissed,
} from './notice-storage'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

test('not dismissed by default', () => {
  expect(isPrivacyNoticeDismissed()).toBe(false)
})

test('dismiss is remembered under tox:ai-chat-notice', () => {
  dismissPrivacyNotice()
  expect(isPrivacyNoticeDismissed()).toBe(true)
  expect(localStorage.getItem('tox:ai-chat-notice')).not.toBeNull()
})

test('blocked storage: shows the notice again and does not throw', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  expect(() => dismissPrivacyNotice()).not.toThrow()
  expect(isPrivacyNoticeDismissed()).toBe(false)
})
