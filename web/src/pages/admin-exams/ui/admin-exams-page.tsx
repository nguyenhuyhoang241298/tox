import { FileText, Plus } from 'lucide-react'
import { useState } from 'react'
import {
  EXAM_QUESTION_TOTAL,
  ExamStatusBadge,
  type ExamSummary,
  useExamsQuery,
} from '@/entities/exam'
import { formatTimeAgo } from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  FormAlert,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'
import { CreateExamForm } from './create-exam-form'

/** Trang Quản trị › Đề thi: danh sách đề và nút tạo đề nháp. */
export function AdminExamsPage() {
  const exams = useExamsQuery()
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<string | null>(null)

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h1 className="text-h1">Đề thi</h1>
          <p className="text-body text-muted-foreground">
            Soạn đề 200 câu theo cấu trúc 7 Part. Chỉ dùng nội dung tự viết hoặc
            có giấy phép, không đưa đề, sách hay audio của ETS vào hệ thống.
          </p>
        </div>
        {!creating && (
          <Button
            onClick={() => {
              setCreated(null)
              setCreating(true)
            }}
          >
            <Plus strokeWidth={1.75} aria-hidden />
            Tạo đề
          </Button>
        )}
      </div>

      {creating && (
        <CreateExamForm
          onCancel={() => setCreating(false)}
          onCreated={(exam) => {
            setCreating(false)
            setCreated(exam.title)
          }}
        />
      )}
      <div aria-live="polite" className="empty:hidden">
        {created && (
          <FormAlert variant="success">{`Đã tạo đề nháp “${created}”.`}</FormAlert>
        )}
      </div>

      <ExamList query={exams} />
    </main>
  )
}

function ExamList({ query }: { query: ReturnType<typeof useExamsQuery> }) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-label="Đang tải danh sách đề">
        <Skeleton className="h-20 w-full rounded-lg" />
        <Skeleton className="h-20 w-full rounded-lg" />
      </div>
    )
  }
  if (query.isError) {
    return (
      <LoadErrorAlert
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      >
        {`Không tải được danh sách đề. ${query.error.message}`}
      </LoadErrorAlert>
    )
  }
  if (query.data.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 pt-6">
          <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
            <FileText className="size-6" strokeWidth={1.75} aria-hidden />
          </span>
          <h2 className="text-h2">Chưa có đề nào</h2>
          <p className="text-body text-muted-foreground">
            Bấm “Tạo đề” để bắt đầu một đề nháp.
          </p>
        </CardContent>
      </Card>
    )
  }
  return (
    <ul className="flex flex-col gap-3" aria-label="Danh sách đề">
      {query.data.map((exam) => (
        <ExamRow key={exam.id} exam={exam} />
      ))}
    </ul>
  )
}

function ExamRow({ exam }: { exam: ExamSummary }) {
  return (
    <li className="border-border bg-card shadow-card flex flex-col gap-2 rounded-lg border p-4 md:flex-row md:items-center md:justify-between md:p-6">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-h3 break-words">{exam.title}</h2>
        <p className="text-label text-muted-foreground tabular-nums">
          {exam.questionCount}/{EXAM_QUESTION_TOTAL} câu · Cập nhật{' '}
          {formatTimeAgo(new Date(exam.updatedAt))}
        </p>
      </div>
      <ExamStatusBadge status={exam.status} />
    </li>
  )
}
