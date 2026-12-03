import { isNudgeSnoozed, snoozeNudge } from './nudge-storage'

const DAY = 86_400_000
const now = new Date('2026-12-03T00:00:00Z')
const KEY = 'tox:passkey-nudge:u1'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

test('not snoozed when nothing is stored', () => {
  expect(isNudgeSnoozed('u1', now)).toBe(false)
})

test('snoozed 29 days ago still counts', () => {
  localStorage.setItem(KEY, new Date(now.getTime() - 29 * DAY).toISOString())
  expect(isNudgeSnoozed('u1', now)).toBe(true)
})

test('snoozed 31 days ago has expired', () => {
  localStorage.setItem(KEY, new Date(now.getTime() - 31 * DAY).toISOString())
  expect(isNudgeSnoozed('u1', now)).toBe(false)
})

test('is per user', () => {
  snoozeNudge('u1', now)
  expect(isNudgeSnoozed('u1', now)).toBe(true)
  expect(isNudgeSnoozed('u2', now)).toBe(false)
})

test('snoozeNudge stores an ISO timestamp', () => {
  snoozeNudge('u1', now)
  expect(localStorage.getItem(KEY)).toBe(now.toISOString())
})

test('a corrupt value is treated as not snoozed', () => {
  localStorage.setItem(KEY, 'không phải ngày')
  expect(isNudgeSnoozed('u1', now)).toBe(false)
})

test('storage errors: not snoozed, and snoozeNudge does not throw', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  expect(isNudgeSnoozed('u1', now)).toBe(false)
  expect(() => snoozeNudge('u1', now)).not.toThrow()
})
