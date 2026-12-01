import { useNavigate, useSearchParams } from 'react-router'
import { useSession } from '@/entities/session'
import { SignInForm } from '@/features/sign-in'
import { safeRedirect } from '@/shared/lib'
import { AuthPageShell, CardDescription, CardHeader } from '@/shared/ui'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { refetch } = useSession()

  async function onSignedIn() {
    // Chuyển trang trước rồi mới tải lại session: nếu ngược lại, GuestOnly bọc /login sẽ đưa về "/"
    // và bỏ mất redirectTo.
    await navigate(safeRedirect(searchParams.get('redirectTo')), {
      replace: true,
    })
    await refetch()
  }

  return (
    <AuthPageShell>
      <SignInForm
        onSignedIn={onSignedIn}
        header={
          <CardHeader>
            <h1 className="text-h1">Đăng nhập</h1>
            <CardDescription>Tiếp tục luyện TOEIC với TOX.</CardDescription>
          </CardHeader>
        }
      />
    </AuthPageShell>
  )
}
