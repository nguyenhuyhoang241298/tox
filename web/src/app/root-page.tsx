import { useSession } from '@/entities/session'
import { HomePage } from '@/pages/home'
import { LandingPage } from '@/pages/landing'

/** "/" shows the landing page to visitors and the learner home once logged in. */
export function RootPage() {
  const { user, isPending } = useSession()
  if (isPending) return null
  return user ? <HomePage /> : <LandingPage />
}
