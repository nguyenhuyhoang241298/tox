import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import { forwardRef, useState } from 'react'
import {
  type ExamDetail,
  isPartNumber,
  type PartNumber,
  useExamValidationQuery,
  type ValidationIssue,
} from '@/entities/exam'
import { useSessionExpiry } from '@/entities/session'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'

const SHOWN = 10

/**
 * Báo cáo kiểm tra đề (GET /:id/validation): lỗi chặn xuất bản trước, cảnh báo sau. Mục gắn với một nhóm có nút
 * "Xem nhóm". Tiêu đề nhận focus (ref) khi xuất bản bị từ chối.
 */
export const ValidationCard = forwardRef<
  HTMLHeadingElement,
  {
    exam: ExamDetail
    onShowGroup: (part: PartNumber, groupId: string) => void
  }
>(function ValidationCard({ exam, onShowGroup }, headingRef) {
  const report = useExamValidationQuery(exam.id)
  useSessionExpiry(report.error)
  const [showAll, setShowAll] = useState(false)

  return (
    <Card>
      <CardHeader>
        <h2
          id="validation-title"
          ref={headingRef}
          tabIndex={-1}
          className="text-h2 outline-none"
        >
          Kiểm tra
        </h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {report.isPending ? (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Đang kiểm tra đề…</span>
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-6 w-full" />
          </div>
        ) : !report.data ? (
          <LoadErrorAlert
            onRetry={() => report.refetch()}
            retrying={report.isFetching}
          >
            {`Không tải được báo cáo kiểm tra. ${report.error?.message ?? ''}`.trim()}
          </LoadErrorAlert>
        ) : (
          <IssueList
            issues={sortIssues(report.data.issues)}
            errorCount={report.data.errorCount}
            warningCount={report.data.warningCount}
            showAll={showAll}
            onShowAll={() => setShowAll(true)}
            groupIds={new Set(exam.groups.map((g) => g.id))}
            onShowGroup={onShowGroup}
          />
        )}
      </CardContent>
    </Card>
  )
})

function sortIssues(issues: ValidationIssue[]) {
  return [...issues].sort(
    (a, b) =>
      Number(a.severity === 'warning') - Number(b.severity === 'warning') ||
      (a.part ?? 0) - (b.part ?? 0),
  )
}

function IssueList({
  issues,
  errorCount,
  warningCount,
  showAll,
  onShowAll,
  groupIds,
  onShowGroup,
}: {
  issues: ValidationIssue[]
  errorCount: number
  warningCount: number
  showAll: boolean
  onShowAll: () => void
  groupIds: Set<string>
  onShowGroup: (part: PartNumber, groupId: string) => void
}) {
  if (issues.length === 0) {
    return (
      <p className="text-body text-success flex items-center gap-2">
        <CircleCheck
          className="size-5 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
        Đề đủ 200 câu và không có lỗi hay cảnh báo.
      </p>
    )
  }
  const shown = showAll ? issues : issues.slice(0, SHOWN)
  return (
    <>
      <p className="text-body">
        {errorCount > 0
          ? `${errorCount} lỗi cần sửa trước khi xuất bản`
          : 'Không còn lỗi, đề xuất bản được'}
        {warningCount > 0 && `, ${warningCount} cảnh báo nên xem lại`}.
      </p>
      <ul className="flex flex-col gap-2">
        {shown.map((issue, index) => {
          const error = issue.severity === 'error'
          const Icon = error ? CircleAlert : TriangleAlert
          const part = issue.part
          const canShow =
            issue.groupId &&
            groupIds.has(issue.groupId) &&
            part &&
            isPartNumber(part)
          return (
            <li
              key={`${issue.code}-${issue.groupId ?? ''}-${issue.questionNumber ?? ''}-${index}`}
              className="border-border flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-body flex items-start gap-2">
                <Icon
                  className={
                    error
                      ? 'text-danger mt-0.5 size-5 shrink-0'
                      : 'text-warning mt-0.5 size-5 shrink-0'
                  }
                  strokeWidth={1.75}
                  aria-hidden
                />
                <span>
                  <span
                    className={
                      error
                        ? 'text-danger font-semibold'
                        : 'text-warning font-semibold'
                    }
                  >
                    {error ? 'Lỗi' : 'Cảnh báo'}
                  </span>
                  {part ? ` · Part ${part}` : ''}: {issue.message}
                </span>
              </p>
              {canShow && (
                <Button
                  variant="secondary"
                  className="shrink-0"
                  onClick={() => onShowGroup(part, issue.groupId as string)}
                >
                  Xem nhóm
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {!showAll && issues.length > SHOWN && (
        <Button variant="link" className="self-start" onClick={onShowAll}>
          Xem thêm {issues.length - SHOWN} mục
        </Button>
      )}
    </>
  )
}
