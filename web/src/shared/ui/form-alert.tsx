import { CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

/** Khung báo lỗi cấp form (không gắn với ô nào), đọc ngay bằng trình đọc màn hình. */
export function FormAlert({
  children,
  action,
}: {
  children: string
  /** Lối thoát đặt sau câu báo (ví dụ link đặt lại mật khẩu). */
  action?: ReactNode
}) {
  return (
    <p
      role="alert"
      className="bg-danger-soft text-danger text-label flex items-start gap-2 rounded-md p-3"
    >
      <CircleAlert
        aria-hidden
        strokeWidth={1.75}
        className="mt-px size-4 shrink-0"
      />
      <span>
        {children}
        {action && <> {action}</>}
      </span>
    </p>
  )
}
