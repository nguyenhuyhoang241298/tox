import { FileText, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import {
  EXAM_QUESTION_TOTAL,
  ExamStatusBadge,
  type ExamSummary,
  useExamsQuery,
} from '@/entities/exam'
import { adminExamPath } from '@/shared/config'
import { formatTimeAgo } from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  FormAlert,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'
import { useSessionExpiry } from '@/entities/session'
import { CreateExamForm } from './create-exam-form'

/** Trang Quản trị › Đề thi: danh sách đề và nút tạo đề nháp. */
export function AdminExamsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [deleted] = useState(
    () => (location.state as { deleted?: string } | null)?.deleted ?? null,
  )
  // Câu "Đã xóa đề" chỉ hiện một lần: xóa state để tải lại trang không hiện lại
  useEffect(() => {
    if (location.state)
      navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])
  const exams = useExamsQuery()
  useSessionExpiry(exams.error)
  const [creating, setCreating] = useState(false)
  const createButton = useRef<HTMLButtonElement>(null)
  const wasCreating = useRef(false)

  // Đóng form (hủy hoặc tạo xong) thì trả con trỏ về nút "Tạo đề", không rơi về đầu trang
  useEffect(() => {
    if (wasCreating.current && !creating) createButton.current?.focus()
    wasCreating.current = creating
  }, [creating])

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h1 className="text-h1">Đề thi</h1>
          <p className="text-body text-muted-foreground">
            Soạn đề 200 câu theo cấu trúc 7 Part. Chỉ dùng nội dung tự viết hoặc
            có giấy phép, không đưa đề, sách hay audio của ETS vào hệ thống.
            Dùng “TOEIC®” như tính từ (ví dụ “đề luyện thi TOEIC®”), không ghép
            thành tên mới.
          </p>
        </div>
        {!creating && (
          <Button
            ref={createButton}
            onClick={() => {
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
          onCreated={(exam) =>
            navigate(adminExamPath(exam.id), { state: { created: exam.title } })
          }
        />
      )}
      {/* Vùng live có sẵn từ đầu để trình đọc màn hình đọc câu báo */}
      <div aria-live="polite" className="empty:-mt-6">
        {deleted && (
          <FormAlert variant="success">{`Đã xóa đề “${deleted}”.`}</FormAlert>
        )}
      </div>

      <ExamList query={exams} />
    </main>
  )
}

function ExamList({ query }: { query: ReturnType<typeof useExamsQuery> }) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Đang tải danh sách đề…</span>
        <Skeleton className="h-20 w-full rounded-lg" />
        <Skeleton className="h-20 w-full rounded-lg" />
      </div>
    )
  }
  const error = query.isError && (
    <LoadErrorAlert onRetry={() => query.refetch()} retrying={query.isFetching}>
      {`Không tải được danh sách đề. ${query.error.message}`}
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
              <FileText className="size-6" strokeWidth={1.75} aria-hidden />
            </span>
            <h2 className="text-h2">Chưa có đề nào</h2>
            <p className="text-body text-muted-foreground">
              Bấm “Tạo đề” để bắt đầu một đề nháp.
            </p>
          </CardContent>
        </Card>
      </>
    )
  }
  return (
    <>
      {error}
      <ul className="flex flex-col gap-3" aria-label="Danh sách đề">
        {query.data.map((exam) => (
          <ExamRow key={exam.id} exam={exam} />
        ))}
      </ul>
    </>
  )
}

function ExamRow({ exam }: { exam: ExamSummary }) {
  return (
    <li className="border-border bg-card shadow-card focus-within:ring-ring relative flex flex-col gap-2 rounded-lg border p-4 focus-within:ring-2 md:flex-row md:items-center md:justify-between md:p-6">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-h3 break-words">
          <Link
            to={adminExamPath(exam.id)}
            className="hover:text-primary underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:outline-none"
          >
            {exam.title}
          </Link>
        </h2>
        <p className="text-label text-muted-foreground tabular-nums">
          {exam.questionCount}/{EXAM_QUESTION_TOTAL} câu · Cập nhật{' '}
          {formatTimeAgo(new Date(exam.updatedAt))}
        </p>
      </div>
      <ExamStatusBadge status={exam.status} />
    </li>
  )
}
