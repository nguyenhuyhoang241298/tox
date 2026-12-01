import { Link } from 'react-router'
import { ForgotPasswordForm } from '@/features/forgot-password'
import { ROUTES } from '@/shared/config'
import { Card, Logo } from '@/shared/ui'

export function ForgotPasswordPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-12">
      <Link
        to={ROUTES.home}
        aria-label="TOX, về trang chủ"
        className="self-center"
      >
        <Logo className="h-8" />
      </Link>
      <Card>
        <ForgotPasswordForm />
      </Card>
    </main>
  )
}
