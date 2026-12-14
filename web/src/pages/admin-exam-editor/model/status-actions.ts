import type { ExamStatus } from '@/entities/exam'
import {
  ADMIN_ROLES,
  CONTENT_ROLES,
  REVIEW_ROLES,
  type UserRole,
} from '@/entities/session'

export type StatusAction = {
  to: ExamStatus
  label: string
  busyLabel: string
  primary: boolean
}

/** Bảng chuyển trạng thái, khớp `TRANSITIONS` của backend (`examService.ts`). */
const ACTIONS: Record<
  ExamStatus,
  (StatusAction & { roles: readonly UserRole[] })[]
> = {
  draft: [
    {
      to: 'review',
      label: 'Gửi duyệt',
      busyLabel: 'Đang gửi…',
      primary: true,
      roles: CONTENT_ROLES,
    },
  ],
  review: [
    {
      to: 'published',
      label: 'Xuất bản',
      busyLabel: 'Đang xuất bản…',
      primary: true,
      roles: REVIEW_ROLES,
    },
    {
      to: 'draft',
      label: 'Trả về nháp',
      busyLabel: 'Đang trả về…',
      primary: false,
      roles: REVIEW_ROLES,
    },
  ],
  published: [
    {
      to: 'draft',
      label: 'Gỡ xuất bản',
      busyLabel: 'Đang gỡ…',
      primary: false,
      roles: ADMIN_ROLES,
    },
  ],
}

/** Các nút chuyển trạng thái mà vai trò này được bấm khi đề đang ở `status`. */
export function statusActions(
  status: ExamStatus,
  role: UserRole,
): StatusAction[] {
  return ACTIONS[status]
    .filter((action) => action.roles.includes(role))
    .map(({ roles: _roles, ...action }) => action)
}
