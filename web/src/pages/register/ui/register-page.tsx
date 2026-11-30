import { Link } from 'react-router'
import { SignUpForm } from '@/features/sign-up'
import { ROUTES } from '@/shared/config'
import { Card, CardDescription, CardHeader, Logo } from '@/shared/ui'

export function RegisterPage() {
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
        {/* Header chỉ hiện ở trạng thái form: màn hình gửi thành công có h1 riêng */}
        <SignUpForm
          header={
            <CardHeader>
              <h1 className="text-h1">Tạo tài khoản</h1>
              <CardDescription>
                Lưu lịch sử làm bài và đồng bộ giữa các thiết bị.
              </CardDescription>
            </CardHeader>
          }
        />
      </Card>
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
    </main>
  )
}
