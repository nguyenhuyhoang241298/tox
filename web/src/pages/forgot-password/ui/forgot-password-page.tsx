import { ForgotPasswordForm } from '@/features/forgot-password'
import { AuthPageShell } from '@/shared/ui'

export function ForgotPasswordPage() {
  return (
    <AuthPageShell>
      <ForgotPasswordForm />
    </AuthPageShell>
  )
}
