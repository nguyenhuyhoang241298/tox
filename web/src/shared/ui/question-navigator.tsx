import { Flag } from 'lucide-react'
import { cn } from '@/shared/lib'

export interface NavigatorItem {
  id: string
  number: number
  answered: boolean
  marked: boolean
}

function itemLabel(item: NavigatorItem, current: boolean): string {
  const parts = [`Câu ${item.number}`]
  parts.push(item.answered ? 'đã làm' : 'chưa làm')
  if (item.marked) parts.push('đánh dấu')
  if (current) parts.push('đang xem')
  return parts.join(', ')
}

/**
 * QuestionNavigator (DESIGN.md) — ô 40px cho từng câu: đã làm = `primary-soft` và số đậm, đánh dấu = biểu tượng cờ,
 * câu hiện tại = viền `ring-2`. Nhãn đọc to nói rõ cả ba trạng thái, không chỉ dựa vào màu.
 */
export function QuestionNavigator({
  items,
  currentId,
  onSelect,
  className,
}: {
  items: NavigatorItem[]
  currentId: string
  onSelect: (id: string) => void
  className?: string
}) {
  return (
    <ul
      aria-label="Danh sách câu"
      className={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2',
        className,
      )}
    >
      {items.map((item) => {
        const current = item.id === currentId
        return (
          <li key={item.id}>
            <button
              type="button"
              aria-label={itemLabel(item, current)}
              aria-current={current ? 'step' : undefined}
              onClick={() => onSelect(item.id)}
              className={cn(
                'text-label relative flex size-11 items-center justify-center rounded-md border tabular-nums transition-colors',
                item.answered
                  ? 'bg-primary-soft text-primary border-primary font-semibold'
                  : 'bg-card border-input hover:bg-muted',
                current && 'ring-ring ring-2 ring-offset-2',
              )}
            >
              {item.number}
              {item.marked && (
                <Flag
                  className="text-warning absolute -top-1.5 -right-1.5 size-4"
                  strokeWidth={1.75}
                  fill="currentColor"
                  aria-hidden
                />
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
