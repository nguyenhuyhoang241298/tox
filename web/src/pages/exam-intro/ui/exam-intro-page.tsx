import { ArrowLeft, FileQuestion } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  type CatalogExam,
  type CatalogMode,
  describeMode,
  ExamProgressBadge,
  lastScore,
  useCatalogExamQuery,
  useStartAttempt,
} from '@/entities/attempt'
import { isPartNumber, PART_INFO } from '@/entities/exam'
import { useSessionExpiry } from '@/entities/session'
import { attemptPath, ROUTES } from '@/shared/config'
import { useInFlightGuard } from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormAlert,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'

const RULES = [
  'Đồng hồ bắt đầu chạy khi bạn bấm “Bắt đầu làm bài” và vẫn chạy khi bạn rời trang.',
  'Hết giờ, bài được nộp tự động với các đáp án đã chọn.',
  'Mỗi đề chỉ có một lượt làm dở. Bấm bắt đầu lần nữa sẽ mở lại lượt đó.',
  'Điểm là điểm ước tính theo bảng quy đổi của TOX, không phải điểm chính thức của ETS.',
]

/** Giới thiệu một đề `/tests/:examId`: cấu trúc, thời gian, quy định và nút bắt đầu (ROOM-05). */
export function ExamIntroPage() {
  const { examId = '' } = useParams()
  const exam = useCatalogExamQuery(examId)
  useSessionExpiry(exam.error)

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <Button asChild variant="link" className="w-fit px-0">
        <Link to={ROUTES.tests}>
          <ArrowLeft strokeWidth={1.75} aria-hidden />
          Kho đề
        </Link>
      </Button>
      <IntroContent query={exam} />
    </main>
  )
}

function IntroContent({
  query,
}: {
  query: ReturnType<typeof useCatalogExamQuery>
}) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Đang tải đề…</span>
        <Skeleton className="h-10 w-2/3 rounded-md" />
        <Skeleton className="h-48 w-full rounded-lg" />
      </div>
    )
  }
  if (!query.data) {
    if (query.error.status === 404) return <NotFound />
    return (
      <LoadErrorAlert
        onRetry={() => query.refetch()}
        retrying={query.isFetching}
      >
        {`Không tải được đề. ${query.error.message}`}
      </LoadErrorAlert>
    )
  }
  return <Intro exam={query.data} />
}

function NotFound() {
  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-3 pt-6">
        <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-md">
          <FileQuestion className="size-6" strokeWidth={1.75} aria-hidden />
        </span>
        <h1 className="text-h2">Không tìm thấy đề</h1>
        <p className="text-body text-muted-foreground">
          Đề này không có hoặc đã ngừng xuất bản. Bạn chọn đề khác trong kho đề
          nhé.
        </p>
      </CardContent>
    </Card>
  )
}

function Intro({ exam }: { exam: CatalogExam }) {
  const score = lastScore(exam.progress)
  return (
    <>
      <div className="flex max-w-[65ch] flex-col gap-2">
        <ExamProgressBadge progress={exam.progress} />
        <h1 className="text-h1 break-words">{exam.title}</h1>
        {exam.description && (
          <p className="text-body text-muted-foreground">{exam.description}</p>
        )}
        {score !== null && (
          <p className="text-body tabular-nums">
            Lần gần nhất: <strong>{score}</strong> điểm ước tính.
          </p>
        )}
      </div>

      {exam.modes.map((mode) => (
        <ModeCard key={mode.mode} exam={exam} mode={mode} />
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Quy định</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="text-body flex max-w-[65ch] list-disc flex-col gap-2 pl-5">
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  )
}

function ModeCard({ exam, mode }: { exam: CatalogExam; mode: CatalogMode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{describeMode(mode)}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <ul className="flex flex-col" aria-label="Cấu trúc đề">
          {mode.parts.map(({ part, questionCount }) => (
            <li
              key={part}
              className="border-border flex items-baseline justify-between gap-4 border-b py-3 last:border-b-0"
            >
              <span className="text-body">
                <span className="font-semibold">Part {part}</span>
                {isPartNumber(part) && ` · ${PART_INFO[part].name}`}
              </span>
              <span className="text-label text-muted-foreground tabular-nums">
                {questionCount} câu
              </span>
            </li>
          ))}
        </ul>
        <StartAction exam={exam} mode={mode} />
      </CardContent>
    </Card>
  )
}

function StartAction({ exam, mode }: { exam: CatalogExam; mode: CatalogMode }) {
  const navigate = useNavigate()
  const start = useStartAttempt()
  const guard = useInFlightGuard()
  const inProgress = exam.progress.inProgress

  if (inProgress) {
    return (
      <Button asChild size="lg" className="w-full sm:w-fit">
        <Link to={attemptPath(inProgress.id)}>Làm tiếp</Link>
      </Button>
    )
  }

  const onStart = () => {
    void guard('start', () =>
      start
        .mutateAsync({ examId: exam.id, mode: mode.mode })
        .then((attempt) => navigate(attemptPath(attempt.id)))
        .catch(() => undefined),
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="empty:hidden">
        {start.isError && <FormAlert>{start.error.message}</FormAlert>}
      </div>
      <Button
        size="lg"
        className="w-full sm:w-fit"
        onClick={onStart}
        disabled={start.isPending}
      >
        {start.isPending ? 'Đang mở phòng thi…' : 'Bắt đầu làm bài'}
      </Button>
    </div>
  )
}
