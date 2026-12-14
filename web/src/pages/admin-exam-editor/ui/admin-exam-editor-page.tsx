import { FileQuestion } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { useExamQuery } from '@/entities/exam'
import { useSession, useSessionExpiry } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { LoadErrorAlert, Skeleton, StatusPanel } from '@/shared/ui'
import { ExamEditor } from './exam-editor'

/** Trang Quản trị › Đề thi › một đề (`/admin/exams/:examId`). */
export function AdminExamEditorPage() {
  const { examId = '' } = useParams()
  const { user } = useSession()
  const exam = useExamQuery(examId)
  useSessionExpiry(exam.error)

  // Đề bị xóa ở nơi khác: lần tải lại trả 404 dù cache còn dữ liệu cũ
  const missing = exam.error?.status === 404 || exam.error?.status === 400
  // RequireRole đã bảo đảm có user và vai trò soạn đề
  if (exam.data && !missing)
    return <ExamEditor exam={exam.data} role={user?.role ?? 'student'} />

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      {exam.isPending ? (
        <div role="status" className="flex flex-col gap-4">
          <span className="sr-only">Đang tải đề…</span>
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-32 w-full rounded-lg" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      ) : missing ? (
        <StatusPanel
          tone="danger"
          icon={
            <FileQuestion className="size-6" strokeWidth={1.75} aria-hidden />
          }
          title="Không tìm thấy đề"
        >
          <p className="text-body text-muted-foreground">
            Đề có thể đã bị xóa hoặc đường dẫn bị sai.
          </p>
          <Link
            to={ROUTES.adminExams}
            className="text-body text-primary underline-offset-4 hover:underline"
          >
            Về danh sách đề
          </Link>
        </StatusPanel>
      ) : (
        <LoadErrorAlert
          onRetry={() => exam.refetch()}
          retrying={exam.isFetching}
        >
          {`Không tải được đề. ${exam.error?.message ?? ''}`.trim()}
        </LoadErrorAlert>
      )}
    </main>
  )
}
