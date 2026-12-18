import { Navigate, useParams } from 'react-router'
import { AttemptNotFound, useAttemptQuery } from '@/entities/attempt'
import { useSessionExpiry } from '@/entities/session'
import { attemptResultPath } from '@/shared/config'
import { LoadErrorAlert, Skeleton } from '@/shared/ui'
import { ExamRoom } from './exam-room'

/** `/attempts/:attemptId`: tải lượt rồi mở phòng thi; lượt đã nộp thì sang trang kết quả. */
export function ExamRoomPage() {
  const { attemptId = '' } = useParams()
  const query = useAttemptQuery(attemptId)
  useSessionExpiry(query.error)

  if (query.isPending) {
    return (
      <div className="flex h-dvh flex-col gap-4 p-4 md:p-6" role="status">
        <span className="sr-only">Đang mở phòng thi…</span>
        <Skeleton className="h-12 w-full rounded-md" />
        <Skeleton className="h-64 w-full max-w-3xl rounded-lg" />
      </div>
    )
  }
  if (!query.data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-4 py-12">
        {query.error.status === 404 ? (
          <AttemptNotFound />
        ) : (
          <LoadErrorAlert
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          >
            {`Không mở được phòng thi. ${query.error.message}`}
          </LoadErrorAlert>
        )}
      </main>
    )
  }
  if (query.data.status === 'submitted') {
    return <Navigate to={attemptResultPath(query.data.id)} replace />
  }
  if (query.data.exam.questionCount === 0) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12">
        <LoadErrorAlert
          onRetry={() => query.refetch()}
          retrying={query.isFetching}
        >
          Đề này chưa có câu hỏi nào để làm.
        </LoadErrorAlert>
      </main>
    )
  }
  return <ExamRoom key={query.data.id} attempt={query.data} />
}
