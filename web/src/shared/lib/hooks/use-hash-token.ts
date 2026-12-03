import { useEffect, useState } from 'react'

/**
 * Đọc `token` trong hash của URL (`#token=…`) đúng một lần, rồi xóa hash khỏi thanh địa chỉ sau khi mount
 * để token không nằm lại trong lịch sử trình duyệt. Trả `null` khi không có token.
 */
export function useHashToken(): string | null {
  const [token] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('token'),
  )

  useEffect(() => {
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  return token
}
