import { ArrowLeft, CircleCheck, CircleMinus, CircleX } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import {
  type AttemptReview,
  AttemptNotFound,
  hasPassage,
  type OptionLetter,
  PassagePanel,
  type ReviewQuestion,
  type StudentGroup,
  type StudentQuestion,
  useAttemptReviewQuery,
} from '@/entities/attempt'
import { useSessionExpiry } from '@/entities/session'
import { attemptPath, attemptResultPath } from '@/shared/config'
import {
  type AnswerOptionState,
  AnswerOption,
  Badge,
  Button,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'

type Outcome = 'correct' | 'wrong' | 'blank'
type Filter = 'all' | Outcome

const outcomeOf = (q: ReviewQuestion): Outcome =>
  q.choice === null ? 'blank' : q.correct ? 'correct' : 'wrong'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'wrong', label: 'Sai' },
  { value: 'blank', label: 'Bỏ trống' },
  { value: 'correct', label: 'Đúng' },
]

/** `/attempts/:attemptId/review`: đề, lựa chọn của học viên, đáp án đúng và giải thích (ROOM-07). */
export function AttemptReviewPage() {
  const { attemptId = '' } = useParams()
  const query = useAttemptReviewQuery(attemptId)
  useSessionExpiry(query.error)

  if (query.isPending) {
    return (
      <Page>
        <div className="flex flex-col gap-4" role="status">
          <span className="sr-only">Đang tải bài làm…</span>
          <Skeleton className="h-10 w-2/3 rounded-md" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      </Page>
    )
  }
  if (!query.data) {
    // Chưa nộp thì không xem được đáp án: quay về phòng thi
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
            {`Không tải được bài làm. ${query.error.message}`}
          </LoadErrorAlert>
        )}
      </Page>
    )
  }
  return (
    <Page>
      <ReviewView review={query.data} />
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

function ReviewView({ review }: { review: AttemptReview }) {
  const [filter, setFilter] = useState<Filter>('all')
  const byId = useMemo(
    () => new Map(review.questions.map((q) => [q.questionId, q])),
    [review.questions],
  )
  const counts = useMemo(() => {
    const result: Record<Filter, number> = {
      all: review.questions.length,
      correct: 0,
      wrong: 0,
      blank: 0,
    }
    for (const q of review.questions) result[outcomeOf(q)] += 1
    return result
  }, [review.questions])

  const shows = (q: StudentQuestion) => {
    const graded = byId.get(q.id)
    return !!graded && (filter === 'all' || outcomeOf(graded) === filter)
  }
  const groups = review.exam.groups.filter((g) => g.questions.some(shows))

  return (
    <>
      <div className="flex flex-col gap-3">
        <Button asChild variant="ghost" className="-ml-3 w-fit">
          <Link to={attemptResultPath(review.id)}>
            <ArrowLeft aria-hidden />
            Về kết quả
          </Link>
        </Button>
        <div className="flex flex-col gap-1">
          <p className="text-label text-muted-foreground">Xem lại bài</p>
          <h1 className="text-h1 break-words">{review.title}</h1>
        </div>
      </div>

      <div
        role="group"
        aria-label="Lọc câu hỏi"
        className="flex flex-wrap gap-2"
      >
        {FILTERS.map((item) => (
          <Button
            key={item.value}
            variant={filter === item.value ? 'primary' : 'secondary'}
            aria-pressed={filter === item.value}
            onClick={() => setFilter(item.value)}
            className="tabular-nums"
          >
            {item.label} ({counts[item.value]})
          </Button>
        ))}
      </div>

      {groups.length === 0 ? (
        <p className="text-body text-muted-foreground">
          Không có câu nào ở mục này.
        </p>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <GroupReview
              key={group.id}
              group={group}
              questions={group.questions.filter(shows)}
              byId={byId}
            />
          ))}
        </div>
      )}
    </>
  )
}

function GroupReview({
  group,
  questions,
  byId,
}: {
  group: StudentGroup
  questions: StudentQuestion[]
  byId: Map<string, ReviewQuestion>
}) {
  return (
    <section className="flex flex-col gap-6">
      {hasPassage(group) && <PassagePanel group={group} />}
      {questions.map((question) => {
        const graded = byId.get(question.id)
        return (
          graded && (
            <QuestionReview
              key={question.id}
              group={group}
              question={question}
              graded={graded}
            />
          )
        )
      })}
    </section>
  )
}

const OUTCOME_BADGE: Record<
  Outcome,
  { label: string; variant: 'success' | 'danger' | 'neutral'; icon: ReactNode }
> = {
  correct: {
    label: 'Đúng',
    variant: 'success',
    icon: <CircleCheck strokeWidth={1.75} aria-hidden />,
  },
  wrong: {
    label: 'Sai',
    variant: 'danger',
    icon: <CircleX strokeWidth={1.75} aria-hidden />,
  },
  blank: {
    label: 'Bỏ trống',
    variant: 'neutral',
    icon: <CircleMinus strokeWidth={1.75} aria-hidden />,
  },
}

function optionState(
  letter: OptionLetter,
  q: ReviewQuestion,
): AnswerOptionState {
  if (letter === q.answer) return 'correct'
  if (letter === q.choice) return 'wrong'
  return 'default'
}

/** Một câu đã chấm: lựa chọn đúng có dấu tích và chữ "Đáp án đúng", lựa chọn sai có dấu x và "Bạn chọn". */
function QuestionReview({
  group,
  question,
  graded,
}: {
  group: StudentGroup
  question: StudentQuestion
  graded: ReviewQuestion
}) {
  const outcome = outcomeOf(graded)
  const badge = OUTCOME_BADGE[outcome]
  const stemId = `review-stem-${question.id}`
  const stem =
    question.stem.trim() ||
    (group.part === 6
      ? `Chỗ trống (${question.number}) trong đoạn văn.`
      : `Câu ${question.number}`)
  return (
    <article
      aria-label={`Câu ${question.number}, ${badge.label.toLowerCase()}`}
      className="border-border bg-card flex flex-col gap-4 rounded-lg border p-4 md:p-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="primary">Câu {question.number}</Badge>
        <Badge variant={badge.variant}>
          {badge.icon}
          {badge.label}
        </Badge>
        <span className="text-label text-muted-foreground">
          Part {group.part}
        </span>
      </div>
      <p id={stemId} className="text-body-lg max-w-[65ch] whitespace-pre-line">
        {stem}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={stemId}
        aria-readonly
        className="flex flex-col gap-3"
      >
        {question.letters.map((letter) => (
          <AnswerOption
            key={letter}
            letter={letter}
            state={optionState(letter, graded)}
            disabled
          >
            <span className="sr-only">{`${letter}. `}</span>
            {question.options?.[letter] ?? ''}
          </AnswerOption>
        ))}
      </div>
      {outcome === 'blank' && (
        <p className="text-label text-muted-foreground">
          Bạn bỏ trống câu này. Đáp án đúng là {graded.answer}.
        </p>
      )}
      {(graded.explanationVi || graded.evidence.length > 0) && (
        <div className="bg-muted flex flex-col gap-3 rounded-md p-4">
          {graded.explanationVi && (
            <div className="flex flex-col gap-1">
              <h3 className="text-label font-semibold">Giải thích</h3>
              <p className="text-body max-w-[65ch] whitespace-pre-line">
                {graded.explanationVi}
              </p>
            </div>
          )}
          {graded.evidence.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-label font-semibold">Căn cứ trong bài</h3>
              <ul className="flex flex-col gap-2">
                {graded.evidence.map((quote, i) => (
                  <li
                    key={i}
                    className="border-primary text-body border-l-2 pl-3 italic"
                  >
                    {quote}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  )
}
