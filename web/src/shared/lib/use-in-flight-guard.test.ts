import { renderHook } from '@testing-library/react'
import { useInFlightGuard } from './use-in-flight-guard'

function deferred() {
  let resolve!: () => void
  let reject!: (e: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('ignores a second call with the same key while the first is running', () => {
  const { result } = renderHook(() => useInFlightGuard())
  const fn = vi.fn(() => new Promise<void>(() => {}))

  const first = result.current('a', fn)
  const second = result.current('a', fn)

  expect(fn).toHaveBeenCalledTimes(1)
  expect(first).toBeInstanceOf(Promise)
  expect(second).toBeUndefined()
})

test('runs calls with different keys side by side', () => {
  const { result } = renderHook(() => useInFlightGuard())
  const fn = vi.fn(() => new Promise<void>(() => {}))

  result.current('a', fn)
  result.current('b', fn)

  expect(fn).toHaveBeenCalledTimes(2)
})

test('releases the key once the call settles, even when it fails', async () => {
  const { result } = renderHook(() => useInFlightGuard())
  const failing = deferred()

  const run = result.current('a', () => failing.promise)
  failing.reject(new Error('mạng lỗi'))
  await expect(run).rejects.toThrow('mạng lỗi')

  const ok = vi.fn().mockResolvedValue('xong')
  await expect(result.current('a', ok)).resolves.toBe('xong')
  expect(ok).toHaveBeenCalledTimes(1)
})

test('keeps the same guard across re-renders', () => {
  const { result, rerender } = renderHook(() => useInFlightGuard())
  const fn = vi.fn(() => new Promise<void>(() => {}))

  result.current('a', fn)
  rerender()
  result.current('a', fn)

  expect(fn).toHaveBeenCalledTimes(1)
})
