import { useEffect, useState } from 'react'

/**
 * Thời gian còn lại theo giờ server: `deadlineAt − (giờ máy + lệch)`, lệch = `serverNow − giờ máy` lúc nhận. Máy để
 * sai giờ vẫn đếm đúng. `syncServerNow` cập nhật lệch mỗi lần server trả giờ (lưu đáp án).
 */
export function useExamClock(deadlineAt: string, serverNow: string) {
  const [offset, setOffset] = useState(() => Date.parse(serverNow) - Date.now())
  const deadline = Date.parse(deadlineAt)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  return {
    remainingMs: Math.max(0, deadline - (now + offset)),
    syncServerNow: (value: string) => {
      const parsed = Date.parse(value)
      if (!Number.isNaN(parsed)) setOffset(parsed - Date.now())
    },
  }
}
