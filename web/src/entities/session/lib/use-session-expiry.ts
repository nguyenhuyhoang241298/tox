import { useCallback, useEffect, useRef } from 'react'
import { useSession } from '../model/use-session'
import { ApiError } from '@/shared/api'

const isUnauthorized = (error: unknown) =>
  error instanceof ApiError && error.status === 401

/**
 * Phiên hết hạn giữa chừng (API trả 401): làm mới session để RequireAuth đưa về /login rồi quay lại trang này.
 * Truyền lỗi của query để tự xử lý (mỗi lỗi một lần); hàm trả về dùng trong `catch` của mutation (`true` nếu đã xử lý).
 */
export function useSessionExpiry(queryError?: unknown) {
  const { refetch } = useSession()
  const refetchRef = useRef(refetch)
  useEffect(() => {
    refetchRef.current = refetch
  })
  useEffect(() => {
    if (isUnauthorized(queryError)) refetchRef.current().catch(() => {})
  }, [queryError])
  return useCallback((error: unknown) => {
    if (!isUnauthorized(error)) return false
    refetchRef.current().catch(() => {})
    return true
  }, [])
}
