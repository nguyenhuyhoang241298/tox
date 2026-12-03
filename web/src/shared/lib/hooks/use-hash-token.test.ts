import { renderHook } from '@testing-library/react'
import { useHashToken } from './use-hash-token'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

test('reads the token from the hash once and strips the hash', () => {
  window.history.replaceState(null, '', '/reset-password?x=1#token=abc')
  const { result, rerender } = renderHook(() => useHashToken())
  expect(result.current).toBe('abc')
  expect(window.location.hash).toBe('')
  expect(window.location.search).toBe('')
  expect(window.location.pathname).toBe('/reset-password')
  // Hash đã bị xóa nhưng lần render sau vẫn giữ token đọc lúc đầu
  rerender()
  expect(result.current).toBe('abc')
})

test('returns null when the hash has no token', () => {
  window.history.replaceState(null, '', '/verify-email#other=1')
  const { result } = renderHook(() => useHashToken())
  expect(result.current).toBeNull()
  expect(window.location.hash).toBe('')
})
