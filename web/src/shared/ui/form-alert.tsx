import { CircleAlert, CircleCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/shared/lib'

/**
 * Khung báo cấp form (không gắn với ô nào), đọc ngay bằng trình đọc màn hình.
 * `error` (mặc định): lỗi, `role="alert"`. `success`: báo thành công, `role="status"`.
 */
export function FormAlert({
  children,
  action,
  variant = 'error',
}: {
  children: string
  /** Lối thoát đặt sau câu báo (ví dụ link đặt lại mật khẩu). */
  action?: ReactNode
  variant?: 'error' | 'success'
}) {
  const success = variant === 'success'
  const Icon = success ? CircleCheck : CircleAlert
  return (
    <p
      role={success ? 'status' : 'alert'}
      className={cn(
        'text-label flex items-start gap-2 rounded-md p-3',
        success ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
      )}
    >
      <Icon aria-hidden strokeWidth={1.75} className="mt-px size-4 shrink-0" />
      <span>
        {children}
        {action && <> {action}</>}
      </span>
    </p>
  )
}
