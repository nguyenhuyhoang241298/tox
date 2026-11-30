import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'

/** Pages for visitors only: logged-in users are sent home. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, isPending } = useSession()
  if (isPending) return null
  if (user) return <Navigate to={ROUTES.home} replace />
  return children
}
