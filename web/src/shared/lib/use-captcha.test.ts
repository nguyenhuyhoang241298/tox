import { act, renderHook } from '@testing-library/react'
import type { TurnstileInstance } from '@marsidev/react-turnstile'
import { useCaptcha } from './use-captcha'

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
