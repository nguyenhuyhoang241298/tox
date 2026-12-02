// Bản giả của @marsidev/react-turnstile cho mọi test (đăng ký trong test-setup.ts).
// Mặc định tự giải: mount và mỗi lần reset() gọi onSuccess('test-captcha-token-<n>').
// Test điều khiển qua `turnstileMock`: tắt autoSolve, solve/expire/fail bằng tay, đếm số lần reset.
/* oxlint-disable react/only-export-components -- file chỉ dùng trong test, không cần fast refresh */
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react'
import type {
  TurnstileInstance,
  TurnstileProps,
} from '@marsidev/react-turnstile'

type Callbacks = Pick<
  TurnstileProps,
  'onSuccess' | 'onExpire' | 'onError' | 'onWidgetLoad'
>

let current: Callbacks = {}
let issued = 0

export const turnstileMock = {
  autoSolve: true,
  resetCount: 0,
  /** Props cuối cùng widget nhận (siteKey, options). */
  lastProps: null as TurnstileProps | null,
  solve(token?: string) {
    issued += 1
    current.onSuccess?.(token ?? `test-captcha-token-${issued}`)
  },
  expire() {
    current.onExpire?.('')
  },
  fail() {
    current.onError?.('network-error')
  },
  /** Đưa về mặc định; test-setup gọi trước mỗi test. */
  reset() {
    turnstileMock.autoSolve = true
    turnstileMock.resetCount = 0
    turnstileMock.lastProps = null
    current = {}
    issued = 0
  },
}

export const Turnstile = forwardRef<
  TurnstileInstance | undefined,
  TurnstileProps
>(function Turnstile(props, ref) {
  // Ghi lại props mới nhất sau mỗi lần render (trước effect tự giải bên dưới)
  useLayoutEffect(() => {
    turnstileMock.lastProps = props
    current = props
  })
  const mounted = useRef(false)
  useImperativeHandle(
    ref,
    () =>
      ({
        reset() {
          turnstileMock.resetCount += 1
          if (turnstileMock.autoSolve)
            queueMicrotask(() => turnstileMock.solve())
        },
        remove() {},
        render() {},
        execute() {},
        getResponse: () => undefined,
        getResponsePromise: () => Promise.resolve(''),
        isExpired: () => false,
      }) as unknown as TurnstileInstance,
  )
  useEffect(() => {
    if (mounted.current) return
    mounted.current = true
    // Như widget thật: báo đã tải xong rồi mới giải
    current.onWidgetLoad?.('mock-widget')
    if (turnstileMock.autoSolve) turnstileMock.solve()
  }, [])
  return <div data-testid="turnstile" />
})
