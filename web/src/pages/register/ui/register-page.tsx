import { Link } from 'react-router'
import { SignUpForm } from '@/features/sign-up'
import { ROUTES } from '@/shared/config'
import {
  AuthDivider,
  AuthPageShell,
  CardDescription,
  CardHeader,
  GoogleSignInButton,
} from '@/shared/ui'

export function RegisterPage() {
  return (
    <AuthPageShell
      footer={
        <p className="text-label text-muted-foreground">
          Khi tạo tài khoản, bạn đồng ý với{' '}
          <Link to={ROUTES.terms} className="text-primary underline">
            Điều khoản
          </Link>{' '}
          và{' '}
          <Link to={ROUTES.privacy} className="text-primary underline">
            Chính sách quyền riêng tư
          </Link>
          .
        </p>
      }
    >
      {/* Header (cả nút Google) chỉ hiện ở trạng thái form: màn hình gửi thành công có h1 riêng */}
      <SignUpForm
        header={
          <>
            <CardHeader>
              <h1 className="text-h1">Tạo tài khoản</h1>
              <CardDescription>
                Lưu lịch sử làm bài và đồng bộ giữa các thiết bị.
              </CardDescription>
            </CardHeader>
            <GoogleSignInButton
              callbackPath={ROUTES.home}
              errorPath={ROUTES.register}
            />
            <AuthDivider />
          </>
        }
      />
    </AuthPageShell>
  )
}
