import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'

/** Pages for signed-in users only: visitors go to /login and come back here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isPending } = useSession()
  const { pathname, search } = useLocation()
  if (isPending) return null
  if (!user) {
    const redirectTo = encodeURIComponent(pathname + search)
    return <Navigate to={`${ROUTES.login}?redirectTo=${redirectTo}`} replace />
  }
  return children
}
