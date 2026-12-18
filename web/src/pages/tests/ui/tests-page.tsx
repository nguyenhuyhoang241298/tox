import { Library } from 'lucide-react'
import { Link } from 'react-router'
import {
  type CatalogExam,
  describeMode,
  ExamProgressBadge,
  lastScore,
  useCatalogQuery,
} from '@/entities/attempt'
import { useSessionExpiry } from '@/entities/session'
import { attemptPath, examIntroPath } from '@/shared/config'
import { formatTimeAgo } from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'

/** Kho đề `/tests`: các đề đã xuất bản và tiến độ của người đang xem (ROOM-05). */
export function TestsPage() {
  const catalog = useCatalogQuery()
  useSessionExpiry(catalog.error)

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h1 className="text-h1">Kho đề</h1>
        <p className="text-body text-muted-foreground">
          Đề luyện thi TOEIC® do TOX biên soạn. Hiện bạn làm được phần Reading
          (Part 5–7); phần Nghe sẽ có sau.
        </p>
      </div>
      <CatalogList query={catalog} />
    </main>
  )
}

function CatalogList({ query }: { query: ReturnType<typeof useCatalogQuery> }) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Đang tải kho đề…</span>
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    )
  }
  const error = query.isError && (
    <LoadErrorAlert onRetry={() => query.refetch()} retrying={query.isFetching}>
      {`Không tải được kho đề. ${query.error.message}`}
    </LoadErrorAlert>
  )
  // Lỗi khi tải lại ngầm: vẫn giữ danh sách đã có, báo lỗi phía trên
  if (!query.data) return error
  if (query.data.length === 0) {
    return (
      <>
        {error}
        <Card>
          <CardContent className="flex flex-col items-start gap-3 pt-6">
            <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
              <Library className="size-6" strokeWidth={1.75} aria-hidden />
            </span>
            <h2 className="text-h2">Chưa có đề nào</h2>
            <p className="text-body text-muted-foreground">
              Đề mới sẽ hiện ở đây ngay khi được xuất bản.
            </p>
          </CardContent>
        </Card>
      </>
    )
  }
  return (
    <>
      {error}
      <ul className="grid gap-4 md:grid-cols-2" aria-label="Danh sách đề">
        {query.data.map((exam) => (
          <ExamCard key={exam.id} exam={exam} />
        ))}
      </ul>
    </>
  )
}

function ExamCard({ exam }: { exam: CatalogExam }) {
  const { inProgress, lastSubmitted } = exam.progress
  const score = lastScore(exam.progress)
  return (
    <li className="border-border bg-card shadow-card flex flex-col gap-4 rounded-lg border p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <ExamProgressBadge progress={exam.progress} />
        <h2 className="text-h2 break-words">
          <Link
            to={examIntroPath(exam.id)}
            className="hover:text-primary underline-offset-4 hover:underline"
          >
            {exam.title}
          </Link>
        </h2>
        {exam.modes.map((mode) => (
          <p
            key={mode.mode}
            className="text-label text-muted-foreground tabular-nums"
          >
            {describeMode(mode)}
          </p>
        ))}
        {lastSubmitted && score !== null && (
          <p className="text-body tabular-nums">
            Lần gần nhất: <strong>{score}</strong> điểm ước tính ·{' '}
            {formatTimeAgo(new Date(lastSubmitted.submittedAt))}
          </p>
        )}
      </div>
      <div className="mt-auto">
        {inProgress ? (
          <Button asChild>
            <Link to={attemptPath(inProgress.id)}>
              Làm tiếp<span className="sr-only">{` ${exam.title}`}</span>
            </Link>
          </Button>
        ) : (
          <Button asChild variant={lastSubmitted ? 'secondary' : 'primary'}>
            <Link to={examIntroPath(exam.id)}>
              {lastSubmitted ? 'Làm lại' : 'Bắt đầu'}
              <span className="sr-only">{` ${exam.title}`}</span>
            </Link>
          </Button>
        )}
      </div>
    </li>
  )
}
