import {
  ResendVerificationForm,
  VerifyEmailPanel,
} from '@/features/verify-email'
import { useHashToken } from '@/shared/lib'
import { AuthPageShell, CardDescription, CardHeader } from '@/shared/ui'

export function VerifyEmailPage() {
  const token = useHashToken()

  return (
    <AuthPageShell>
      {token ? (
        <VerifyEmailPanel token={token} />
      ) : (
        <div className="flex flex-col gap-4">
          <CardHeader>
            <h1 className="text-h1">Xác minh email</h1>
            <CardDescription>
              Nhập email để nhận link kích hoạt mới.
            </CardDescription>
          </CardHeader>
          <ResendVerificationForm />
        </div>
      )}
    </AuthPageShell>
  )
}
