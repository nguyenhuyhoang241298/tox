import { isSessionFresh } from './fresh-session'

const now = new Date('2026-12-03T10:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)

test('fresh below 10 minutes, not fresh from 10 minutes', () => {
  expect(isSessionFresh(ago(599_999), now)).toBe(true)
  expect(isSessionFresh(ago(600_000), now)).toBe(false)
})

test('no session is not fresh', () => {
  expect(isSessionFresh(null, now)).toBe(false)
})
