import { History } from 'lucide-react'
import { Link } from 'react-router'
import {
  type AttemptHistoryItem,
  EXAM_MODE_LABELS,
  formatDateTime,
  mainScore,
  useAttemptHistoryQuery,
} from '@/entities/attempt'
import { useSessionExpiry } from '@/entities/session'
import { attemptResultPath, attemptReviewPath, ROUTES } from '@/shared/config'
import {
  Badge,
  Button,
  Card,
  CardContent,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'

/** `/history`: các lượt đã nộp, mới nhất trước; mở lại kết quả hoặc bài xem lại (ROOM-07). */
export function HistoryPage() {
  const query = useAttemptHistoryQuery()
  useSessionExpiry(query.error)

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h1 className="text-h1">Lịch sử làm bài</h1>
        <p className="text-body text-muted-foreground">
          Các lượt bạn đã nộp, mới nhất ở trên. Mở một lượt để xem điểm hoặc xem
          lại từng câu.
        </p>
      </div>
      <HistoryList query={query} />
    </main>
  )
}

function HistoryList({
  query,
}: {
  query: ReturnType<typeof useAttemptHistoryQuery>
}) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Đang tải lịch sử…</span>
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    )
  }
  const error = query.isError && (
    <LoadErrorAlert onRetry={() => query.refetch()} retrying={query.isFetching}>
      {`Không tải được lịch sử. ${query.error.message}`}
    </LoadErrorAlert>
  )
  if (!query.data) return error
  if (query.data.length === 0) {
    return (
      <>
        {error}
        <Card>
          <CardContent className="flex flex-col items-start gap-3 pt-6">
            <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
              <History className="size-6" strokeWidth={1.75} aria-hidden />
            </span>
            <h2 className="text-h2">Bạn chưa nộp bài nào</h2>
            <p className="text-body text-muted-foreground">
              Làm xong một đề, kết quả sẽ được lưu ở đây.
            </p>
            <Button asChild>
              <Link to={ROUTES.tests}>Vào kho đề</Link>
            </Button>
          </CardContent>
        </Card>
      </>
    )
  }
  return (
    <>
      {error}
      <ul className="flex flex-col gap-3" aria-label="Các lượt đã nộp">
        {query.data.map((item) => (
          <HistoryRow key={item.id} item={item} />
        ))}
      </ul>
    </>
  )
}

function HistoryRow({ item }: { item: AttemptHistoryItem }) {
  const score = mainScore(item)
  return (
    <li className="border-border bg-card shadow-card flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-center md:gap-6 md:p-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-h3 break-words">
          <Link
            to={attemptResultPath(item.id)}
            className="hover:text-primary underline-offset-4 hover:underline"
          >
            {item.title}
          </Link>
        </h2>
        <p className="text-label text-muted-foreground tabular-nums">
          {EXAM_MODE_LABELS[item.mode]}
          {item.submittedAt && ` · ${formatDateTime(item.submittedAt)}`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body tabular-nums">
            {score === null ? (
              'Chưa có điểm'
            ) : (
              <>
                <strong>{score}</strong> điểm ước tính
              </>
            )}
            {item.readingCorrect !== null &&
              item.totalScore === null &&
              ` · đúng ${item.readingCorrect} câu`}
          </span>
          {item.submitReason === 'timeout' && (
            <Badge>Nộp tự động khi hết giờ</Badge>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <Button asChild variant="secondary">
          <Link to={attemptResultPath(item.id)}>
            Kết quả<span className="sr-only">{` ${item.title}`}</span>
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to={attemptReviewPath(item.id)}>
            Xem lại<span className="sr-only">{` ${item.title}`}</span>
          </Link>
        </Button>
      </div>
    </li>
  )
}
