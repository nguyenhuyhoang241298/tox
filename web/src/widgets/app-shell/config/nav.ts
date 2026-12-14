import {
  FileText,
  History,
  House,
  Library,
  type LucideIcon,
  PencilLine,
  Timer,
} from 'lucide-react'
import { type AppRoute, ROUTES } from '@/shared/config'

export interface NavItem {
  to: AppRoute
  label: string
  icon: LucideIcon
}

/** Menu chính của sidebar (nhóm "Học tập"). Thêm trang mới: thêm một dòng ở đây. */
export const MAIN_NAV: readonly NavItem[] = [
  { to: ROUTES.home, label: 'Trang chủ', icon: House },
  { to: ROUTES.tests, label: 'Kho đề', icon: Library },
  { to: ROUTES.practice, label: 'Luyện theo Part', icon: PencilLine },
  { to: ROUTES.miniTest, label: 'Mini test', icon: Timer },
  { to: ROUTES.history, label: 'Lịch sử làm bài', icon: History },
]

/** Nhóm "Quản trị": chỉ hiện với vai trò soạn đề (editor, reviewer, admin). */
export const ADMIN_NAV: readonly NavItem[] = [
  { to: ROUTES.adminExams, label: 'Đề thi', icon: FileText },
]

/** `/` chỉ khớp chính xác; mục khác khớp cả trang con (`/settings` sáng ở `/settings/security`). */
export function isNavItemActive(pathname: string, to: string): boolean {
  if (to === ROUTES.home) return pathname === ROUTES.home
  return pathname === to || pathname.startsWith(`${to}/`)
}
