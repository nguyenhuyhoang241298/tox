import { Outlet } from 'react-router'
import { useSession } from '@/entities/session'
import { AppShell } from '@/widgets/app-shell'

/**
 * Layout route: người đã đăng nhập thấy trang trong khung có sidebar; khách thấy trang trơn (landing và các trang
 * "sắp ra mắt" là trang công khai). Session đang tải thì chưa hiện gì để không nháy khung.
 */
export function AppLayout() {
  const { user, isPending } = useSession()
  if (isPending) return null
  if (!user) return <Outlet />
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
