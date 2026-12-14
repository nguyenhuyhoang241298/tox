import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  type ExamDetail,
  type ExamGroup,
  PART_INFO,
  type PartNumber,
  SET_TYPE_LABELS,
} from '@/entities/exam'
import { Button } from '@/shared/ui'
import { groupSummary, questionRange } from '../lib/question-range'
import { isEditablePart, partCounts } from '../lib/part-counts'

/** Danh sách nhóm câu của một Part: số câu, loại, tóm tắt, sửa, lên/xuống, xóa (có xác nhận). */
export function GroupList({
  exam,
  part,
  editable,
  busy,
  onAdd,
  onEdit,
  onMove,
  onRemove,
}: {
  exam: ExamDetail
  part: PartNumber
  /** Đề đang là nháp. */
  editable: boolean
  /** Một thao tác trên nhóm đang gửi: khóa các nút để không gửi chồng. */
  busy: boolean
  onAdd: () => void
  onEdit: (group: ExamGroup) => void
  onMove: (group: ExamGroup, direction: 'up' | 'down') => void
  onRemove: (group: ExamGroup) => void
}) {
  const info = PART_INFO[part]
  const groups = exam.groups.filter((g) => g.part === part)
  const count = partCounts(exam, part)
  const formReady = isEditablePart(part)

  return (
    <section aria-labelledby="group-list-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="group-list-title"
            tabIndex={-1}
            className="text-h2 outline-none"
          >
            Part {part}: {info.name}
          </h2>
          <p className="text-label text-muted-foreground tabular-nums">
            {count.questions}/{info.questions} câu · {count.groups}/
            {info.groups} nhóm
          </p>
        </div>
        {editable && formReady && (
          <Button onClick={onAdd} disabled={busy}>
            <Plus strokeWidth={1.75} aria-hidden />
            Thêm nhóm
          </Button>
        )}
      </div>
      {editable && !formReady && (
        <p className="text-body text-muted-foreground">
          Form soạn Part 1–4 (người nói, kịch bản, ảnh) có ở bước tiếp theo. Ở
          đây vẫn sắp xếp và xóa được nhóm đã có.
        </p>
      )}
      {groups.length === 0 ? (
        <p className="text-body text-muted-foreground">
          Part này chưa có nhóm câu nào.
        </p>
      ) : (
        <ol
          className="flex flex-col gap-2"
          aria-label={`Nhóm câu Part ${part}`}
        >
          {groups.map((group, index) => (
            <GroupRow
              key={group.id}
              group={group}
              editable={editable}
              formReady={formReady}
              busy={busy}
              first={index === 0}
              last={index === groups.length - 1}
              onEdit={() => onEdit(group)}
              onMove={(direction) => onMove(group, direction)}
              onRemove={() => onRemove(group)}
            />
          ))}
        </ol>
      )}
    </section>
  )
}

function GroupRow({
  group,
  editable,
  formReady,
  busy,
  first,
  last,
  onEdit,
  onMove,
  onRemove,
}: {
  group: ExamGroup
  editable: boolean
  formReady: boolean
  busy: boolean
  first: boolean
  last: boolean
  onEdit: () => void
  onMove: (direction: 'up' | 'down') => void
  onRemove: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const keepButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  const range = questionRange(group)
  const summary = groupSummary(group)

  // Mở xác nhận: con trỏ vào nút an toàn "Giữ lại"; đóng (giữ lại) thì về nút "Xóa"
  useEffect(() => {
    if (confirming) keepButton.current?.focus()
    else if (wasConfirming.current) deleteButton.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  return (
    <li
      id={`group-${group.id}`}
      tabIndex={-1}
      className="border-border bg-card focus-visible:ring-ring flex flex-col gap-3 rounded-lg border p-4 outline-none focus-visible:ring-2 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-h3">{range}</h3>
        <p className="text-label text-muted-foreground break-words">
          {SET_TYPE_LABELS[group.setType] ?? group.setType}
          {summary && ` · ${summary}`}
        </p>
      </div>
      {editable &&
        (confirming ? (
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label={`Xác nhận xóa ${range}`}
          >
            <p className="text-label">
              Xóa nhóm {range.toLowerCase()}? Không khôi phục được.
            </p>
            <Button variant="destructive" onClick={onRemove} disabled={busy}>
              Xóa
            </Button>
            <Button
              ref={keepButton}
              variant="secondary"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Giữ lại
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {formReady && (
              <Button
                variant="secondary"
                onClick={onEdit}
                disabled={busy}
                aria-label={`Sửa ${range.toLowerCase()}`}
              >
                <Pencil strokeWidth={1.75} aria-hidden />
                Sửa
              </Button>
            )}
            <Button
              id={`move-up-${group.id}`}
              variant="secondary"
              size="icon"
              aria-label={`Đưa ${range.toLowerCase()} lên`}
              onClick={() => onMove('up')}
              disabled={busy || first}
            >
              <ArrowUp strokeWidth={1.75} aria-hidden />
            </Button>
            <Button
              id={`move-down-${group.id}`}
              variant="secondary"
              size="icon"
              aria-label={`Đưa ${range.toLowerCase()} xuống`}
              onClick={() => onMove('down')}
              disabled={busy || last}
            >
              <ArrowDown strokeWidth={1.75} aria-hidden />
            </Button>
            <Button
              ref={deleteButton}
              variant="secondary"
              onClick={() => setConfirming(true)}
              disabled={busy}
              aria-label={`Xóa ${range.toLowerCase()}`}
            >
              <Trash2 strokeWidth={1.75} aria-hidden />
              Xóa
            </Button>
          </div>
        ))}
    </li>
  )
}
