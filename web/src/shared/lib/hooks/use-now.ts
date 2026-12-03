import { useEffect, useState } from 'react'

/**
 * Thời điểm hiện tại cho một điều kiện theo giờ (vd. "phiên còn fresh"): lấy lúc mount, rồi render lại đúng lúc
 * `changeAt` (nếu còn ở tương lai) để điều kiện tự đổi mà không cần thao tác hay chuyển trang.
 */
export function useNow(changeAt: Date | null): Date {
  const [now, setNow] = useState(() => new Date())
  const at = changeAt?.getTime() ?? null
  const current = now.getTime()

  useEffect(() => {
    if (at === null || current >= at) return
    // Không lấy giờ sớm hơn `at`: hẹn giờ có thể chạy sớm vài mili giây
    const id = setTimeout(
      () => setNow(new Date(Math.max(Date.now(), at))),
      at - Date.now(),
    )
    return () => clearTimeout(id)
  }, [at, current])

  return now
}
