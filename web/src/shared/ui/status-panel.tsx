import { useEffect, useRef, type ReactNode } from 'react'
import { cn } from '@/shared/lib'

interface StatusPanelProps {
  icon: ReactNode
  title: string
  /** Màu nền của biểu tượng: dùng token ngữ nghĩa, mặc định `success`. */
  tone?: 'success' | 'danger'
  children?: ReactNode
}

const TONE = {
  success: 'bg-success-soft text-success',
  danger: 'bg-danger-soft text-danger',
} as const

/**
 * Màn hình trạng thái thay cho form (đã gửi, thành công…): biểu tượng + h1 + nội dung.
 * Focus chuyển tới tiêu đề khi hiện để trình đọc màn hình đọc trạng thái mới.
 */
export function StatusPanel({
  icon,
  title,
  tone = 'success',
  children,
}: StatusPanelProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-md',
          TONE[tone],
        )}
      >
        {icon}
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="text-h1 outline-none">
        {title}
      </h1>
      {children}
    </div>
  )
}
