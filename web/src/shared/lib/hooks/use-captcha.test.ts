import { act, renderHook } from '@testing-library/react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import {
  CAPTCHA_LOAD_TIMEOUT_MS,
  CAPTCHA_PENDING_LABEL,
  useCaptcha,
} from './use-captcha'

test('token is null until the widget solves, then set', () => {
  const { result } = renderHook(() => useCaptcha())
  expect(result.current.token).toBeNull()
  act(() => result.current.widget.onSuccess('tok-a'))
  expect(result.current.token).toBe('tok-a')
})

test('expire clears the token', () => {
  const { result } = renderHook(() => useCaptcha())
  act(() => result.current.widget.onSuccess('tok-a'))
  act(() => result.current.widget.onExpire())
  expect(result.current.token).toBeNull()
})

test('error sets loadFailed and clears the token', () => {
  const { result } = renderHook(() => useCaptcha())
  act(() => result.current.widget.onSuccess('tok-a'))
  act(() => result.current.widget.onError())
  expect(result.current.token).toBeNull()
  expect(result.current.loadFailed).toBe(true)
})

test('a later success clears loadFailed', () => {
  const { result } = renderHook(() => useCaptcha())
  act(() => result.current.widget.onError())
  act(() => result.current.widget.onSuccess('tok-b'))
  expect(result.current.loadFailed).toBe(false)
})

test('reset clears the token and resets the widget once', () => {
  const { result } = renderHook(() => useCaptcha())
  const reset = vi.fn()
  result.current.widget.ref.current = { reset } as unknown as TurnstileInstance
  act(() => result.current.widget.onSuccess('tok-a'))
  act(() => result.current.reset())
  expect(result.current.token).toBeNull()
  expect(reset).toHaveBeenCalledTimes(1)
})

test('submit passes the current token and resets after success', async () => {
  const { result } = renderHook(() => useCaptcha())
  const reset = vi.fn()
  result.current.widget.ref.current = { reset } as unknown as TurnstileInstance
  act(() => result.current.widget.onSuccess('tok-a'))
  const send = vi.fn().mockResolvedValue('ok')
  await act(async () => {
    await expect(result.current.submit(send)).resolves.toBe('ok')
  })
  expect(send).toHaveBeenCalledWith('tok-a')
  expect(reset).toHaveBeenCalledTimes(1)
  expect(result.current.token).toBeNull()
})

test('submit resets after a failure and rethrows', async () => {
  const { result } = renderHook(() => useCaptcha())
  const reset = vi.fn()
  result.current.widget.ref.current = { reset } as unknown as TurnstileInstance
  act(() => result.current.widget.onSuccess('tok-a'))
  const boom = { status: 401 }
  await act(async () => {
    await expect(
      result.current.submit(() => Promise.reject(boom)),
    ).rejects.toBe(boom)
  })
  expect(reset).toHaveBeenCalledTimes(1)
})

test('submit without a token does not send', async () => {
  const { result } = renderHook(() => useCaptcha())
  const send = vi.fn()
  await act(async () => {
    await expect(result.current.submit(send)).rejects.toMatchObject({
      code: 'MISSING_RESPONSE',
    })
  })
  expect(send).not.toHaveBeenCalled()
})

test('pending label copy', () => {
  expect(CAPTCHA_PENDING_LABEL).toBe('Đang kiểm tra bảo mật…')
})

describe('widget that never loads', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  test('sets loadFailed after CAPTCHA_LOAD_TIMEOUT_MS without load or token', () => {
    const { result } = renderHook(() => useCaptcha())
    act(() => vi.advanceTimersByTime(CAPTCHA_LOAD_TIMEOUT_MS - 1))
    expect(result.current.loadFailed).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.loadFailed).toBe(true)
  })

  test('no timeout once the widget has loaded (user may still be ticking)', () => {
    const { result } = renderHook(() => useCaptcha())
    act(() => result.current.widget.onWidgetLoad('w1'))
    act(() => vi.advanceTimersByTime(CAPTCHA_LOAD_TIMEOUT_MS * 2))
    expect(result.current.loadFailed).toBe(false)
  })

  test('no timeout once a token arrived', () => {
    const { result } = renderHook(() => useCaptcha())
    act(() => result.current.widget.onSuccess('tok'))
    act(() => vi.advanceTimersByTime(CAPTCHA_LOAD_TIMEOUT_MS * 2))
    expect(result.current.loadFailed).toBe(false)
  })
})

test('unsupported browser sets loadFailed', () => {
  const { result } = renderHook(() => useCaptcha())
  act(() => result.current.widget.onUnsupported())
  expect(result.current.loadFailed).toBe(true)
})

test('expire clears the token and asks the widget for a new one', () => {
  const { result } = renderHook(() => useCaptcha())
  const reset = vi.fn()
  result.current.widget.ref.current = { reset } as unknown as TurnstileInstance
  act(() => result.current.widget.onSuccess('tok-a'))
  act(() => result.current.widget.onExpire())
  expect(result.current.token).toBeNull()
  expect(reset).toHaveBeenCalledTimes(1)
})
