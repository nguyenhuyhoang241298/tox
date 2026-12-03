import { formatTimeAgo } from './time-ago'

const now = new Date('2026-12-03T12:00:00Z').getTime()
const ago = (ms: number) => new Date(now - ms)

test.each([
  [30_000, 'vừa xong'],
  [5 * 60_000, '5 phút trước'],
  [3 * 3_600_000, '3 giờ trước'],
  [2 * 86_400_000, '2 ngày trước'],
])('%i ms ago → %s', (ms, text) => {
  expect(formatTimeAgo(ago(ms), now)).toBe(text)
})
