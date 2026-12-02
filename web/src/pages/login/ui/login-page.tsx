import { useNavigate, useSearchParams } from 'react-router'
import { useSession } from '@/entities/session'
import { SignInForm } from '@/features/sign-in'
import { ROUTES } from '@/shared/config'
import { safeRedirect } from '@/shared/lib'
import {
  AuthDivider,
  AuthPageShell,
  CardDescription,
  CardHeader,
  GoogleSignInButton,
} from '@/shared/ui'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { refetch } = useSession()
  const redirectTo = safeRedirect(searchParams.get('redirectTo'))
  // Google lỗi thì quay lại đây, vẫn giữ đích cũ
  const errorPath =
    redirectTo === ROUTES.home
      ? ROUTES.login
      : `${ROUTES.login}?${new URLSearchParams({ redirectTo })}`

  async function onSignedIn() {
    // Chuyển trang trước rồi mới tải lại session: nếu ngược lại, GuestOnly bọc /login sẽ đưa về "/"
    // và bỏ mất redirectTo.
    await navigate(redirectTo, { replace: true })
    await refetch()
  }

  return (
    <AuthPageShell>
      <SignInForm
        onSignedIn={onSignedIn}
        header={
          <>
            <CardHeader>
              <h1 className="text-h1">Đăng nhập</h1>
              <CardDescription>Tiếp tục luyện TOEIC với TOX.</CardDescription>
            </CardHeader>
            <GoogleSignInButton
              callbackPath={redirectTo}
              errorPath={errorPath}
            />
            <AuthDivider />
          </>
        }
      />
    </AuthPageShell>
  )
}
