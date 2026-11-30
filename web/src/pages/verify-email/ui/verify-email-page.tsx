import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  ResendVerificationForm,
  VerifyEmailPanel,
} from '@/features/verify-email'
import { ROUTES } from '@/shared/config'
import { Card, CardDescription, CardHeader, Logo } from '@/shared/ui'

export function VerifyEmailPage() {
  // Read once: the hash is stripped from the address bar right after mount.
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
      </Card>
    </main>
  )
}
