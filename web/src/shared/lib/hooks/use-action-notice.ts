import { useCallback, useState } from 'react'
import { useInFlightGuard } from './use-in-flight-guard'

/** Câu báo cấp card sau một thao tác. `reauth`: kèm nút "Đăng nhập lại" (phiên không còn fresh). */
export type Notice = {
  variant: 'error' | 'success'
  text: string
  reauth?: boolean
}

type RunOptions = {
  /** Câu báo cho lỗi; `null` thì im lặng (vd. người dùng tự hủy hộp thoại passkey). */
  onError: (err: unknown) => Notice | null
  /** Câu báo khi thành công; bỏ trống thì không báo. */
  done?: string
}

/**
 * Chạy một thao tác của card: chặn gửi hai lần theo `key` (`useInFlightGuard`), xóa câu báo cũ, rồi hiện câu thành
 * công hoặc lỗi. `run` trả `true` khi thao tác xong không lỗi (lần bấm bị chặn trả `false`).
 */
export function useActionNotice(initial: Notice | null = null) {
  const guard = useInFlightGuard()
  const [notice, setNotice] = useState<Notice | null>(initial)

  const run = useCallback(
    async (
      key: string,
      call: () => Promise<unknown>,
      { onError, done }: RunOptions,
    ): Promise<boolean> => {
      const sending = guard(key, call)
      if (!sending) return false
      setNotice(null)
      try {
        await sending
        if (done) setNotice({ variant: 'success', text: done })
        return true
      } catch (err) {
        setNotice(onError(err))
        return false
      }
    },
    [guard],
  )

  return { notice, setNotice, run }
}
