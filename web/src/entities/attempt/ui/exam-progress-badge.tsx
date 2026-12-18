import { CheckCircle2, CircleDashed, Clock } from 'lucide-react'
import { Badge } from '@/shared/ui'
import type { ExamProgress } from '../model/types'

/** Trạng thái của người đang xem với một đề: đang làm dở, đã làm hoặc chưa làm (chữ kèm biểu tượng, không chỉ màu). */
export function ExamProgressBadge({ progress }: { progress: ExamProgress }) {
  if (progress.inProgress) {
    return (
      <Badge variant="warning">
        <Clock strokeWidth={1.75} aria-hidden />
        Đang làm dở
      </Badge>
    )
  }
  if (progress.lastSubmitted) {
    return (
      <Badge variant="success">
        <CheckCircle2 strokeWidth={1.75} aria-hidden />
        Đã làm
      </Badge>
    )
  }
  return (
    <Badge>
      <CircleDashed strokeWidth={1.75} aria-hidden />
      Chưa làm
    </Badge>
  )
}
