import { ResetLinkInvalid, ResetPasswordForm } from '@/features/reset-password'
import { useHashToken } from '@/shared/lib'
import { AuthPageShell } from '@/shared/ui'

export function ResetPasswordPage() {
  const token = useHashToken()

  return (
    <AuthPageShell>
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <ResetLinkInvalid message="Link không hợp lệ." />
      )}
    </AuthPageShell>
  )
}
