import { FileQuestion } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { useAttemptQuery } from '@/entities/attempt'
import { useSessionExpiry } from '@/entities/session'
import { attemptResultPath, ROUTES } from '@/shared/config'
import {
  Button,
  Card,
  CardContent,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'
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
          <Card>
            <CardContent className="flex flex-col items-start gap-3 pt-6">
              <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
                <FileQuestion
                  className="size-6"
                  strokeWidth={1.75}
                  aria-hidden
                />
              </span>
              <h1 className="text-h2">Không tìm thấy lượt làm bài</h1>
              <p className="text-body text-muted-foreground">
                Đường dẫn này không còn đúng hoặc không phải lượt làm của bạn.
              </p>
              <Button asChild>
                <Link to={ROUTES.tests}>Về kho đề</Link>
              </Button>
            </CardContent>
          </Card>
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
