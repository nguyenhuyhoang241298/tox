import { ArrowLeft, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { hasRole, useSession, type UserRole } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { Button, Card, CardContent, StatusPanel } from '@/shared/ui'
import { RequireAuth } from './require-auth'

/**
 * Trang chỉ cho một số vai trò: khách về /login (qua RequireAuth), người không đủ quyền thấy trang báo không có
 * quyền. Chỉ là lớp giao diện: API vẫn tự kiểm tra vai trò (403).
 */
export function RequireRole({
  roles,
  children,
}: {
  roles: readonly UserRole[]
  children: ReactNode
}) {
  return (
    <RequireAuth>
      <RoleGate roles={roles}>{children}</RoleGate>
    </RequireAuth>
  )
}

function RoleGate({
  roles,
  children,
}: {
  roles: readonly UserRole[]
  children: ReactNode
}) {
  const { user } = useSession()
  if (hasRole(user, roles)) return children
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-12">
      <Card>
        <CardContent className="pt-6">
          <StatusPanel
            tone="danger"
            icon={
              <ShieldAlert className="size-6" strokeWidth={1.75} aria-hidden />
            }
            title="Bạn không có quyền vào trang này"
          >
            <p className="text-body text-muted-foreground">
              Trang này dành cho người soạn và duyệt đề. Nếu bạn cần quyền này,
              hãy liên hệ quản trị viên TOX.
            </p>
            <Button asChild className="self-start">
              <Link to={ROUTES.home}>
                <ArrowLeft strokeWidth={1.75} aria-hidden />
                Về trang chủ
              </Link>
            </Button>
          </StatusPanel>
        </CardContent>
      </Card>
    </main>
  )
}
