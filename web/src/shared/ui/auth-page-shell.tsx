import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { Card } from './card'
import { Logo } from './logo'

interface AuthPageShellProps {
  /** Nội dung trong thẻ (form, màn hình trạng thái…). */
  children: ReactNode
  /** Nội dung dưới thẻ, ngoài Card (vd. dòng điều khoản ở trang đăng ký). */
  footer?: ReactNode
}

/** Khung chung của các trang tài khoản: cột hẹp giữa màn hình, logo về trang chủ, rồi Card. */
export function AuthPageShell({ children, footer }: AuthPageShellProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-12">
      <Link
        to={ROUTES.home}
        aria-label="TOX, về trang chủ"
        className="self-center"
      >
        <Logo className="h-8" />
      </Link>
      <Card>{children}</Card>
      {footer}
    </main>
  )
}
