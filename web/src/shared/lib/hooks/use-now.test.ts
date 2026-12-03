import { act, renderHook } from '@testing-library/react'
import { useNow } from './use-now'

const NOW = new Date('2026-12-03T10:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
})

afterEach(() => {
  vi.useRealTimers()
})

test('returns the mount time until the change time, then the new time', () => {
  const changeAt = new Date(NOW.getTime() + 60_000)
  const { result } = renderHook(() => useNow(changeAt))
  expect(result.current).toEqual(NOW)

  act(() => vi.advanceTimersByTime(59_999))
  expect(result.current).toEqual(NOW)

  act(() => vi.advanceTimersByTime(1))
  expect(result.current).toEqual(changeAt)
})

test('does not schedule anything for a past change time or null', () => {
  renderHook(() => useNow(new Date(NOW.getTime() - 1)))
  renderHook(() => useNow(null))
  expect(vi.getTimerCount()).toBe(0)
})
