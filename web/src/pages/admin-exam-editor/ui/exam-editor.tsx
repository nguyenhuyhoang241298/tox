import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  examApi,
  examKeys,
  type ExamDetail,
  type ExamGroup,
  type ExamInput,
  type ExamStatus,
  type GroupInput,
  PART_INFO,
  isPartNumber,
  type PartNumber,
  useDeleteExam,
  useExamMutation,
  type ValidationReport,
} from '@/entities/exam'
import { type UserRole, useSessionExpiry } from '@/entities/session'
import { ApiError } from '@/shared/api'
import { ROUTES } from '@/shared/config'
import { useInFlightGuard } from '@/shared/lib'
import {
  FormAlert,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui'
import { questionRange } from '../lib/question-range'
import { ExamHeader } from './exam-header'
import { ExamInfoForm } from './exam-info-form'
import { GroupForm } from './group-form'
import { ListeningGroupForm } from './listening-group-form'
import { isListeningPart } from '../model/listening-form'
import { GroupList } from './group-list'
import { PartOverview } from './part-overview'
import { AudioScriptCard } from './audio-script-card'
import { ValidationCard } from './validation-card'

type Notice = { variant: 'success' | 'error'; text: string }
type Panel =
  | { kind: 'add'; part: PartNumber }
  | { kind: 'edit'; group: ExamGroup }
  | { kind: 'info' }

const isReport = (data: unknown): data is ValidationReport =>
  typeof data === 'object' &&
  data !== null &&
  Array.isArray((data as ValidationReport).issues)

/** Trình sửa một đề: mọi thao tác ghi đều qua API và nhận lại đề đầy đủ (cache chi tiết được thay ngay). */
export function ExamEditor({
  exam,
  role,
}: {
  exam: ExamDetail
  role: UserRole
}) {
  const id = exam.id
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const handleExpiry = useSessionExpiry()
  const guard = useInFlightGuard()
  // Mở ở Part của nhóm đầu tiên (đề trống: Part 1)
  const [part, setPart] = useState<PartNumber>(() => {
    const first = exam.groups[0]?.part
    return first !== undefined && isPartNumber(first) ? first : 1
  })
  const [panel, setPanelState] = useState<Panel | null>(null)
  /** Nút đã mở Sheet: đóng Sheet thì con trỏ về đây (trừ khi đã chọn nơi khác, ví dụ nhóm vừa lưu). */
  const opener = useRef<HTMLElement | null>(null)
  const afterClose = useRef<string | null>(null)
  const setPanel = (next: Panel | null) => {
    if (next && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement
    }
    setPanelState(next)
  }
  const location = useLocation()
  const created = (location.state as { created?: string } | null)?.created
  // Vừa tạo đề ở trang danh sách: báo ở đây (trang danh sách đã chuyển sang trình sửa)
  const [notice, setNotice] = useState<Notice | null>(
    created
      ? {
          variant: 'success',
          text: `Đã tạo đề nháp “${created}”. Bấm một Part rồi “Thêm nhóm” để soạn câu.`,
        }
      : null,
  )
  const focusTarget = useRef<string | null>(null)
  const [, setFocusRequest] = useState(0)
  /** Xin đưa con trỏ tới phần tử có id này ở lần vẽ kế tiếp (có thể sau khi danh sách nhóm đổi). */
  const setFocusTarget = (target: string) => {
    focusTarget.current = target
    setFocusRequest((n) => n + 1)
  }
  const validationHeading = useRef<HTMLHeadingElement>(null)

  // Câu "Đã tạo đề" chỉ hiện một lần: xóa state để tải lại trang hay quay lại không hiện lại
  useEffect(() => {
    if (created) navigate(location.pathname, { replace: true, state: null })
  }, [created, location.pathname, navigate])

  const saveGroup = useExamMutation(
    id,
    (v: { groupId?: string; input: GroupInput }) =>
      v.groupId
        ? examApi.replaceGroup(id, v.groupId, v.input)
        : examApi.addGroup(id, v.input),
  )
  const moveGroup = useExamMutation(
    id,
    (v: { groupId: string; direction: 'up' | 'down' }) =>
      examApi.moveGroup(id, v.groupId, v.direction),
  )
  const removeGroup = useExamMutation(id, (groupId: string) =>
    examApi.removeGroup(id, groupId),
  )
  const setStatus = useExamMutation(id, (status: ExamStatus) =>
    examApi.setStatus(id, status),
  )
  const saveInfo = useExamMutation(id, (input: ExamInput) =>
    examApi.update(id, input),
  )
  const deleteExam = useDeleteExam(id)

  const groupBusy =
    moveGroup.isPending || removeGroup.isPending || saveGroup.isPending
  const examBusy =
    setStatus.isPending || deleteExam.isPending || saveInfo.isPending
  const editable = exam.status === 'draft'
  // Chỉ sửa được đề nháp: đề vừa chuyển trạng thái (kể cả do người khác, 409) thì đóng form đang mở
  const shownPanel = editable ? panel : null

  // Sau thao tác, khi lần vẽ kế tiếp xong, đưa con trỏ tới phần tử theo id (nút vừa bấm, nhóm vừa lưu…)
  useEffect(() => {
    const target = focusTarget.current
    if (!target) return
    const element = document.getElementById(target)
    if (!element) return
    focusTarget.current = null
    element.focus()
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'nearest' })
    }
  })

  /** Lỗi chung của một thao tác: hết phiên thì để RequireAuth xử lý, còn lại hiện câu báo. */
  const fail = (error: unknown) => {
    if (handleExpiry(error)) return
    setNotice({
      variant: 'error',
      text:
        error instanceof Error
          ? error.message
          : 'Không thực hiện được. Thử lại.',
    })
  }

  const run = <T,>(
    key: string,
    action: () => Promise<T>,
    done: (result: T) => void,
  ) => {
    setNotice(null)
    const sending = guard(key, action)
    if (!sending) return
    sending.then(done, fail)
  }

  const onSaveGroup = async (input: GroupInput) => {
    const editing = panel?.kind === 'edit' ? panel.group : undefined
    setNotice(null)
    try {
      const saved = await saveGroup.mutateAsync({ groupId: editing?.id, input })
      const group = editing
        ? saved.groups.find((g) => g.id === editing.id)
        : saved.groups.find((g) => !exam.groups.some((old) => old.id === g.id))
      if (group) afterClose.current = `group-${group.id}`
      setPanel(null)
      const label = group ? questionRange(group).toLowerCase() : 'câu'
      setNotice({
        variant: 'success',
        text: editing
          ? `Đã lưu nhóm ${label}.`
          : `Đã thêm nhóm ${label} vào Part ${input.part}.`,
      })
    } catch (error) {
      if (handleExpiry(error)) return
      throw error
    }
  }

  const onMove = (group: ExamGroup, direction: 'up' | 'down') =>
    run(
      `move-${group.id}`,
      () => moveGroup.mutateAsync({ groupId: group.id, direction }),
      (saved) => {
        const siblings = saved.groups.filter((g) => g.part === group.part)
        const index = siblings.findIndex((g) => g.id === group.id)
        // Giữ con trỏ ở nút vừa bấm; nhóm đã lên đầu/xuống cuối thì nút kia
        const atEdge =
          direction === 'up' ? index === 0 : index === siblings.length - 1
        const other = direction === 'up' ? 'down' : 'up'
        setFocusTarget(`move-${atEdge ? other : direction}-${group.id}`)
      },
    )

  const onRemove = (group: ExamGroup) => {
    const range = questionRange(group).toLowerCase()
    run(
      `remove-${group.id}`,
      () => removeGroup.mutateAsync(group.id),
      () => {
        setNotice({ variant: 'success', text: `Đã xóa nhóm ${range}.` })
        setFocusTarget('group-list-title')
      },
    )
  }

  const onChangeStatus = (status: ExamStatus) => {
    setNotice(null)
    const sending = guard(`status-${status}`, () =>
      setStatus.mutateAsync(status),
    )
    if (!sending) return
    sending.then(
      (saved) => {
        setNotice({ variant: 'success', text: STATUS_DONE[saved.status] })
        // Nút vừa bấm biến mất theo trạng thái mới: đưa con trỏ về tiêu đề đề
        setFocusTarget('exam-title')
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 409) {
          setNotice({
            variant: 'error',
            text: 'Trạng thái đề vừa được người khác đổi. Đề đã được tải lại, xem trạng thái mới rồi thử lại.',
          })
          return
        }
        if (
          error instanceof ApiError &&
          error.status === 422 &&
          isReport(error.data)
        ) {
          queryClient.setQueryData(examKeys.validation(id), error.data)
          setNotice({
            variant: 'error',
            text: `Chưa xuất bản được: đề còn ${error.data.errorCount} lỗi. Xem mục Kiểm tra.`,
          })
          validationHeading.current?.focus()
          return
        }
        fail(error)
      },
    )
  }

  const onSaveInfo = async (input: ExamInput) => {
    setNotice(null)
    try {
      await saveInfo.mutateAsync(input)
      setPanel(null)
      setNotice({ variant: 'success', text: 'Đã lưu thông tin đề.' })
    } catch (error) {
      if (handleExpiry(error)) return
      throw error
    }
  }

  const onDelete = () =>
    run(
      'delete-exam',
      () => deleteExam.mutateAsync(),
      () => navigate(ROUTES.adminExams, { state: { deleted: exam.title } }),
    )

  const onShowGroup = (target: PartNumber, groupId: string) => {
    setPart(target)
    setFocusTarget(`group-${groupId}`)
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <ExamHeader
        exam={exam}
        role={role}
        busy={examBusy}
        deleting={deleteExam.isPending}
        pendingStatus={
          setStatus.isPending ? (setStatus.variables ?? null) : null
        }
        onChangeStatus={onChangeStatus}
        onEditInfo={() => setPanel({ kind: 'info' })}
        onDelete={onDelete}
      />
      {/* Vùng live có sẵn từ đầu để trình đọc màn hình đọc câu báo sau mỗi thao tác */}
      <div aria-live="polite" className="empty:-mt-6">
        {notice && (
          <FormAlert variant={notice.variant}>{notice.text}</FormAlert>
        )}
      </div>
      <ValidationCard
        ref={validationHeading}
        exam={exam}
        onShowGroup={onShowGroup}
      />
      <PartOverview exam={exam} selected={part} onSelect={setPart} />
      <GroupList
        exam={exam}
        part={part}
        editable={editable}
        busy={groupBusy}
        onAdd={() => setPanel({ kind: 'add', part })}
        onEdit={(group) => setPanel({ kind: 'edit', group })}
        onMove={onMove}
        onRemove={onRemove}
      />
      <AudioScriptCard exam={exam} />

      <Sheet
        open={shownPanel !== null}
        onOpenChange={(open) => !open && setPanel(null)}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto p-4 sm:max-w-2xl md:p-6"
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const target = afterClose.current
              ? document.getElementById(afterClose.current)
              : opener.current
            afterClose.current = null
            target?.focus()
          }}
        >
          {shownPanel && (
            <PanelBody
              panel={shownPanel}
              exam={exam}
              onSaveGroup={onSaveGroup}
              onSaveInfo={onSaveInfo}
              onClose={() => setPanel(null)}
            />
          )}
        </SheetContent>
      </Sheet>
    </main>
  )
}

const STATUS_DONE: Record<ExamStatus, string> = {
  draft: 'Đã trả đề về nháp, sửa tiếp được.',
  review: 'Đã gửi duyệt. Đề chỉ xem được cho tới khi được trả về nháp.',
  published: 'Đã xuất bản đề.',
}

function PanelBody({
  panel,
  exam,
  onSaveGroup,
  onSaveInfo,
  onClose,
}: {
  panel: Panel
  exam: ExamDetail
  onSaveGroup: (input: GroupInput) => Promise<void>
  onSaveInfo: (input: ExamInput) => Promise<void>
  onClose: () => void
}) {
  if (panel.kind === 'info') {
    return (
      <>
        <SheetHeader className="p-0 pr-12">
          <SheetTitle>Sửa thông tin đề</SheetTitle>
          <SheetDescription>
            Tiêu đề và mô tả hiện trong danh sách đề.
          </SheetDescription>
        </SheetHeader>
        <ExamInfoForm exam={exam} onSave={onSaveInfo} onCancel={onClose} />
      </>
    )
  }
  const part = (
    panel.kind === 'add' ? panel.part : panel.group.part
  ) as PartNumber
  const group = panel.kind === 'edit' ? panel.group : undefined
  const firstNumber = group?.questions[0]?.number ?? null
  return (
    <>
      <SheetHeader className="p-0 pr-12">
        <SheetTitle>
          {group
            ? `Sửa nhóm ${questionRange(group).toLowerCase()}`
            : `Thêm nhóm Part ${part}`}
        </SheetTitle>
        <SheetDescription>
          Part {part}: {PART_INFO[part].name}. Lưu xong, mục Kiểm tra cập nhật
          theo nội dung mới.
        </SheetDescription>
      </SheetHeader>
      {isListeningPart(part) ? (
        <ListeningGroupForm
          part={part}
          group={group}
          firstNumber={firstNumber}
          onSave={onSaveGroup}
          onCancel={onClose}
        />
      ) : (
        <GroupForm
          part={part}
          group={group}
          firstNumber={firstNumber}
          onSave={onSaveGroup}
          onCancel={onClose}
        />
      )}
    </>
  )
}
