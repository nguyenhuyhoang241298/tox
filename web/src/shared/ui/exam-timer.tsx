import { AlarmClock, Clock } from 'lucide-react'
import { cn, formatRemaining } from '@/shared/lib'

const WARNING_MS = 5 * 60_000
const DANGER_MS = 60_000

function minutesLabel(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000))
  return `Thời gian còn lại ${minutes} phút`
}

/**
 * ExamTimer (DESIGN.md) — viên tròn góc phải thanh trên, số `tabular-nums`. Dưới 5 phút màu `warning`, dưới 1 phút
 * `danger` kèm biểu tượng. Trình đọc màn hình chỉ được báo ở mốc 5 phút và 1 phút, không báo từng giây.
 */
export function ExamTimer({
  remainingMs,
  className,
}: {
  remainingMs: number
  className?: string
}) {
  const level =
    remainingMs <= DANGER_MS
      ? 'danger'
      : remainingMs <= WARNING_MS
        ? 'warning'
        : 'normal'
  // Vùng live chỉ đổi chữ khi qua mốc, nên trình đọc màn hình báo đúng hai lần
  const announcement =
    level === 'danger'
      ? 'Còn 1 phút làm bài.'
      : level === 'warning'
        ? 'Còn 5 phút làm bài.'
        : ''

  const Icon = level === 'danger' ? AlarmClock : Clock
  return (
    <>
      <span
        role="timer"
        aria-label={minutesLabel(remainingMs)}
        data-level={level}
        className={cn(
          'text-label inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold tabular-nums',
          level === 'normal' && 'bg-muted text-foreground',
          level === 'warning' && 'bg-warning-soft text-warning',
          level === 'danger' && 'bg-danger-soft text-danger',
          className,
        )}
      >
        <Icon className="size-4" strokeWidth={1.75} aria-hidden />
        {formatRemaining(remainingMs)}
      </span>
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  )
}
