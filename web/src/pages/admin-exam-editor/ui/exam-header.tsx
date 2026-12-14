import { ChevronLeft, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import {
  type ExamDetail,
  type ExamStatus,
  ExamStatusBadge,
} from '@/entities/exam'
import type { UserRole } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { Button } from '@/shared/ui'
import { statusActions } from '../model/status-actions'

/** Đầu trang trình sửa: quay lại danh sách, tiêu đề, trạng thái, nút chuyển trạng thái, sửa thông tin, xóa đề. */
export function ExamHeader({
  exam,
  role,
  busy,
  deleting,
  pendingStatus,
  onChangeStatus,
  onEditInfo,
  onDelete,
}: {
  exam: ExamDetail
  role: UserRole
  /** Một thao tác trên đề đang gửi. */
  busy: boolean
  deleting: boolean
  /** Trạng thái đang chuyển tới (để nút hiện "Đang…"). */
  pendingStatus: ExamStatus | null
  onChangeStatus: (status: ExamStatus) => void
  onEditInfo: () => void
  onDelete: () => void
}) {
  const actions = statusActions(exam.status, role)
  const canDelete = role === 'admin'
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const keepButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)

  useEffect(() => {
    if (confirmingDelete) keepButton.current?.focus()
    else if (wasConfirming.current) deleteButton.current?.focus()
    wasConfirming.current = confirmingDelete
  }, [confirmingDelete])

  return (
    <header className="flex flex-col gap-4">
      <Link
        to={ROUTES.adminExams}
        className="text-label text-primary flex min-h-11 items-center gap-1 self-start underline-offset-4 hover:underline"
      >
        <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden />
        Danh sách đề
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[65ch] min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1
              id="exam-title"
              tabIndex={-1}
              className="text-h1 break-words outline-none"
            >
              {exam.title}
            </h1>
            <ExamStatusBadge status={exam.status} />
          </div>
          {exam.description && (
            <p className="text-body text-muted-foreground whitespace-pre-line">
              {exam.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.to}
              variant={action.primary ? 'primary' : 'secondary'}
              onClick={() => onChangeStatus(action.to)}
              disabled={busy}
            >
              {pendingStatus === action.to ? action.busyLabel : action.label}
            </Button>
          ))}
          {exam.status === 'draft' && (
            <Button variant="secondary" onClick={onEditInfo} disabled={busy}>
              <Pencil strokeWidth={1.75} aria-hidden />
              Sửa thông tin
            </Button>
          )}
          {canDelete && !confirmingDelete && (
            <Button
              ref={deleteButton}
              variant="secondary"
              onClick={() => setConfirmingDelete(true)}
              disabled={busy}
            >
              <Trash2 strokeWidth={1.75} aria-hidden />
              Xóa đề
            </Button>
          )}
        </div>
      </div>
      {confirmingDelete && (
        <div
          role="group"
          aria-label="Xác nhận xóa đề"
          className="border-danger bg-danger-soft flex flex-col gap-3 rounded-lg border p-4"
        >
          <p className="text-body text-danger">
            Xóa đề “{exam.title}” cùng toàn bộ {exam.groups.length} nhóm câu?
            Không khôi phục được.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={onDelete} disabled={busy}>
              {deleting ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
            </Button>
            <Button
              ref={keepButton}
              variant="secondary"
              onClick={() => setConfirmingDelete(false)}
              disabled={busy}
            >
              Giữ lại
            </Button>
          </div>
        </div>
      )}
      {exam.status !== 'draft' && (
        <p className="text-body bg-muted rounded-md p-3">
          {exam.status === 'review'
            ? 'Đề đang chờ duyệt nên chỉ xem được. Người duyệt hoặc quản trị viên trả về nháp để sửa tiếp.'
            : 'Đề đã xuất bản nên chỉ xem được. Quản trị viên gỡ xuất bản (trả về nháp) để sửa.'}
        </p>
      )}
    </header>
  )
}
