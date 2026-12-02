import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toGoogleErrorMessage } from './google-sign-in'

/**
 * Lỗi đăng nhập Google mà server gửi về qua `?error=<mã>`: trả câu báo và xóa `error` (cùng `error_description`)
 * khỏi URL để tải lại trang hay chia sẻ link không hiện lại lỗi cũ. Các tham số khác (vd. `redirectTo`) giữ nguyên.
 */
export function useOAuthError(): string | null {
  const [searchParams, setSearchParams] = useSearchParams()
  const code = searchParams.get('error')
  // Giữ câu báo sau khi đã xóa tham số khỏi URL
  const [message] = useState(() => (code ? toGoogleErrorMessage(code) : null))

  useEffect(() => {
    if (!code) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('error')
        next.delete('error_description')
        return next
      },
      { replace: true },
    )
  }, [code, setSearchParams])

  return message
}
