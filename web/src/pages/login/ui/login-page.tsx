import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '@/entities/session'
import { SignInForm } from '@/features/sign-in'
import { ROUTES } from '@/shared/config'
import { safeRedirect } from '@/shared/lib'
import { Card, CardDescription, CardHeader, Logo } from '@/shared/ui'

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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-12">
      <Link
        to={ROUTES.home}
        aria-label="TOX, về trang chủ"
        className="self-center"
      >
        <Logo className="h-8" />
      </Link>
      <Card>
        <SignInForm
          onSignedIn={onSignedIn}
          header={
            <CardHeader>
              <h1 className="text-h1">Đăng nhập</h1>
              <CardDescription>Tiếp tục luyện TOEIC với TOX.</CardDescription>
            </CardHeader>
          }
        />
      </Card>
    </main>
  )
}
