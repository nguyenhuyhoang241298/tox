import { useNavigate, useSearchParams } from 'react-router'
import { useSession } from '@/entities/session'
import {
  GoogleSignInButton,
  toGoogleErrorMessage,
} from '@/features/google-sign-in'
import { PasskeySignInButton } from '@/features/passkey-sign-in'
import { SignInForm } from '@/features/sign-in'
import { safeRedirect, useOneTimeSearchParams } from '@/shared/lib'
import {
  AuthPageShell,
  CardDescription,
  CardHeader,
  FormAlert,
} from '@/shared/ui'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { refetch } = useSession()
  // Google chuyển về /login?error=<mã> khi thất bại: đọc một lần rồi xóa khỏi URL (giữ redirectTo),
  // để tải lại trang không hiện lại lỗi cũ. Không bao giờ hiện error_description (tiếng Anh, lấy từ URL).
  const { error: googleError } = useOneTimeSearchParams(
    ['error'],
    ['error_description'],
  )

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
        aboveForm={
          <>
            {googleError && (
              <FormAlert>{toGoogleErrorMessage(googleError)}</FormAlert>
            )}
            <GoogleSignInButton
              redirectTo={safeRedirect(searchParams.get('redirectTo'))}
            />
            <PasskeySignInButton onSignedIn={onSignedIn} />
          </>
        }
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
