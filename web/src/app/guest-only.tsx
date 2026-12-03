import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'

/**
 * Pages for visitors only: logged-in users are sent home. Renders nothing only until the session first loads:
 * Better Auth reports `isPending` again on every refetch while signed out (the passkey client refetches after each
 * passkey sign-in, failed ones included), and unmounting the page then would drop its error message.
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, isPending } = useSession()
  const [loaded, setLoaded] = useState(false)
  if (!isPending && !loaded) setLoaded(true)
  if (isPending && !loaded) return null
  if (user) return <Navigate to={ROUTES.home} replace />
  return children
}
