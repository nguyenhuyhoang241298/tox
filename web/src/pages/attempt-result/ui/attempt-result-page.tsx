import { CircleCheck, CircleMinus, CircleX, Clock } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import {
  type AttemptResult,
  AttemptNotFound,
  EXAM_MODE_LABELS,
  formatDateTime,
  formatDuration,
  type Tally,
  useAttemptResultQuery,
} from '@/entities/attempt'
import { isPartNumber, PART_INFO } from '@/entities/exam'
import { useSessionExpiry } from '@/entities/session'
import {
  attemptPath,
  attemptReviewPath,
  examIntroPath,
  ROUTES,
} from '@/shared/config'
import {
  Button,
  Card,
  CardContent,
  LoadErrorAlert,
  ProgressBar,
  Skeleton,
} from '@/shared/ui'

/** `/attempts/:attemptId/result`: điểm ước tính, đúng/sai/bỏ trống, kết quả theo Part và kỹ năng (ROOM-07). */
export function AttemptResultPage() {
  const { attemptId = '' } = useParams()
  const query = useAttemptResultQuery(attemptId)
  useSessionExpiry(query.error)

  if (query.isPending) {
    return (
      <Page>
        <div className="flex flex-col gap-4" role="status">
          <span className="sr-only">Đang tải kết quả…</span>
          <Skeleton className="h-10 w-2/3 rounded-md" />
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </Page>
    )
  }
  if (!query.data) {
    // Lượt chưa nộp: chưa có kết quả, quay về phòng thi làm tiếp
    if (query.error.status === 409) {
      return <Navigate to={attemptPath(attemptId)} replace />
    }
    return (
      <Page>
        {query.error.status === 404 ? (
          <AttemptNotFound />
        ) : (
          <LoadErrorAlert
            onRetry={() => query.refetch()}
            retrying={query.isFetching}
          >
            {`Không tải được kết quả. ${query.error.message}`}
          </LoadErrorAlert>
        )}
      </Page>
    )
  }
  return (
    <Page>
      <ResultView result={query.data} />
    </Page>
  )
}

function Page({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      {children}
    </main>
  )
}

function ResultView({ result }: { result: AttemptResult }) {
  const score = result.totalScore ?? result.readingScore
  const scoreMax = result.totalScore === null ? 495 : 990
  const correct =
    result.totalScore === null ? result.readingCorrect : result.overall.correct
  const weakest = [...result.bySkillTag].sort(
    (a, b) => ratio(a) - ratio(b) || b.total - a.total,
  )

  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-label text-muted-foreground">Kết quả bài làm</p>
        <h1 className="text-h1 break-words">{result.title}</h1>
        <p className="text-body text-muted-foreground tabular-nums">
          {[
            EXAM_MODE_LABELS[result.mode],
            result.submittedAt &&
              `Nộp lúc ${formatDateTime(result.submittedAt)}`,
            `Làm trong ${formatDuration(result.durationMs)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      {result.submitReason === 'timeout' && (
        <p className="bg-muted text-label flex items-start gap-2 rounded-md p-3">
          <Clock
            aria-hidden
            strokeWidth={1.75}
            className="mt-px size-4 shrink-0"
          />
          Hết giờ nên bài được nộp tự động, các câu chưa làm tính là bỏ trống.
        </p>
      )}

      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div className="flex flex-col">
              <span className="text-label text-muted-foreground">
                {result.totalScore === null
                  ? 'Điểm Reading ước tính'
                  : 'Tổng điểm ước tính'}
              </span>
              <span className="text-display font-semibold tabular-nums">
                {score ?? '—'}
                <span className="text-h3 text-muted-foreground font-normal">
                  /{scoreMax}
                </span>
              </span>
            </div>
            {correct !== null && (
              <p className="text-body-lg tabular-nums">
                Đúng <strong>{correct}</strong>/{result.overall.total} câu
              </p>
            )}
          </div>
          <TallyRow tally={result.overall} />
          <p className="text-caption text-muted-foreground">
            Điểm quy đổi ước tính từ số câu đúng, không phải điểm chính thức của
            ETS.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to={attemptReviewPath(result.id)}>Xem lại bài</Link>
        </Button>
        {result.examId && (
          <Button asChild variant="secondary">
            <Link to={examIntroPath(result.examId)}>Làm lại đề này</Link>
          </Button>
        )}
        <Button asChild variant="ghost">
          <Link to={ROUTES.history}>Lịch sử làm bài</Link>
        </Button>
      </div>

      <section aria-labelledby="by-part" className="flex flex-col gap-3">
        <h2 id="by-part" className="text-h2">
          Theo Part
        </h2>
        <ul className="flex flex-col gap-3">
          {result.byPart.map((part) => (
            <li key={part.part} className="flex flex-col gap-1">
              <span className="text-label">
                Part {part.part}
                {isPartNumber(part.part) && ` · ${PART_INFO[part.part].name}`}
              </span>
              <ProgressBar
                value={part.correct}
                max={part.total}
                label={`Part ${part.part}: số câu đúng`}
              />
            </li>
          ))}
        </ul>
      </section>

      {weakest.length > 0 && (
        <section aria-labelledby="by-skill" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="by-skill" className="text-h2">
              Theo kỹ năng
            </h2>
            <p className="text-body text-muted-foreground">
              Kỹ năng làm sai nhiều nhất ở trên cùng.
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {weakest.map((skill) => (
              <li key={skill.skillTag} className="flex flex-col gap-1">
                <span className="text-label break-words">{skill.skillTag}</span>
                <ProgressBar
                  value={skill.correct}
                  max={skill.total}
                  label={`${skill.skillTag}: số câu đúng`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function ratio(tally: Tally) {
  return tally.total > 0 ? tally.correct / tally.total : 1
}

/** Đúng / Sai / Bỏ trống: mỗi ô có biểu tượng và chữ, không chỉ dựa vào màu. */
function TallyRow({ tally }: { tally: Tally }) {
  const items = [
    {
      label: 'Đúng',
      value: tally.correct,
      icon: <CircleCheck className="text-success size-5" aria-hidden />,
    },
    {
      label: 'Sai',
      value: tally.wrong,
      icon: <CircleX className="text-danger size-5" aria-hidden />,
    },
    {
      label: 'Bỏ trống',
      value: tally.blank,
      icon: (
        <CircleMinus className="text-muted-foreground size-5" aria-hidden />
      ),
    },
  ]
  return (
    <dl className="grid grid-cols-3 gap-3">
      {items.map((item) => (
        <div
          key={item.label}
          className="bg-muted flex flex-col gap-1 rounded-md p-3"
        >
          <dt className="text-label text-muted-foreground flex items-center gap-1.5">
            {item.icon}
            {item.label}
          </dt>
          <dd className="text-h2 tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
