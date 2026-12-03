import { useCallback, useRef } from 'react'

export type InFlightGuard = <T>(
  key: string,
  fn: () => Promise<T>,
) => Promise<T> | undefined

/**
 * Chặn gửi hai lần: `isPending` của TanStack Query chỉ cập nhật ở lần render sau, nên lần bấm thứ hai ngay sau lần
 * đầu vẫn thấy nút mở. Gọi `guard(key, fn)`: nếu lần trước cùng `key` chưa xong thì bỏ qua (trả `undefined`).
 * Key khác nhau chạy song song (ví dụ mỗi dòng một nút). Lỗi của `fn` vẫn ném ra và nhả key.
 */
export function useInFlightGuard(): InFlightGuard {
  const running = useRef(new Set<string>())
  return useCallback(<T>(key: string, fn: () => Promise<T>) => {
    if (running.current.has(key)) return undefined
    running.current.add(key)
    return fn().finally(() => {
      running.current.delete(key)
    })
  }, [])
}
