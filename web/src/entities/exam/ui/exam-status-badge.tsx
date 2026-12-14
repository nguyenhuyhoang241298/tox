import { CircleCheck, Clock, PencilLine } from 'lucide-react'
import { Badge } from '@/shared/ui'
import { EXAM_STATUS_LABELS, type ExamStatus } from '../model/types'

const VARIANT = {
  draft: 'neutral',
  review: 'warning',
  published: 'success',
} as const

const ICON = { draft: PencilLine, review: Clock, published: CircleCheck }

/** Trạng thái đề: biểu tượng + chữ, không chỉ dựa vào màu. */
export function ExamStatusBadge({ status }: { status: ExamStatus }) {
  const Icon = ICON[status]
  return (
    <Badge variant={VARIANT[status]}>
      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
      {EXAM_STATUS_LABELS[status]}
    </Badge>
  )
}
