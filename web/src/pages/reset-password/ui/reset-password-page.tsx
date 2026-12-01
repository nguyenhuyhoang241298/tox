import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ResetLinkInvalid, ResetPasswordForm } from '@/features/reset-password'
import { ROUTES } from '@/shared/config'
import { Card, Logo } from '@/shared/ui'

export function ResetPasswordPage() {
  // Đọc một lần: hash bị xóa khỏi thanh địa chỉ ngay sau khi mount.
  const [token] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('token'),
  )

  useEffect(() => {
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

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
        {token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <ResetLinkInvalid message="Link không hợp lệ." />
        )}
      </Card>
    </main>
  )
}
