import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { isSessionFresh, NoticeAlert, useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { isPlatformAuthenticatorAvailable } from '@/shared/lib'
import { Button } from '@/shared/ui'
import { isNudgeSnoozed, snoozeNudge } from '../model/nudge-storage'
import { useAddPasskeyAction } from '../model/use-add-passkey-action'
import { usePasskeysQuery } from '../model/use-passkeys'

const PLATFORM_QUERY_KEY = ['webauthn', 'platform-authenticator'] as const

/**
 * Lời mời tạo passkey ở đầu nội dung `AppShell` (AUTH-44): chỉ hiện khi máy có authenticator tích hợp, phiên còn
 * fresh (vừa đăng nhập), user chưa có passkey, chưa chọn "Để sau" trong 30 ngày và không ở trang Bảo mật.
 * Không hiện gì cho tới khi các kiểm tra bất đồng bộ xong, để khỏi nháy.
 */
export function PasskeyNudge() {
  const { user, sessionCreatedAt } = useSession()
  const { pathname } = useLocation()
  const [dismissed, setDismissed] = useState(false)
  const platform = useQuery({
    queryKey: PLATFORM_QUERY_KEY,
    queryFn: isPlatformAuthenticatorAvailable,
    staleTime: Number.POSITIVE_INFINITY,
  })
  const passkeys = usePasskeysQuery(user?.id ?? null)
  const { add, notice, isPending } = useAddPasskeyAction({ announce: false })

  const [now] = useState(() => new Date())
  const visible =
    user !== null &&
    !dismissed &&
    pathname !== ROUTES.settingsSecurity &&
    isSessionFresh(sessionCreatedAt, now) &&
    platform.data === true &&
    passkeys.isSuccess &&
    passkeys.data.length === 0 &&
    !isNudgeSnoozed(user.id, now)
  if (!visible) return null

  function later() {
    if (user) snoozeNudge(user.id, new Date())
    setDismissed(true)
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2">
      <section
        aria-labelledby="passkey-nudge-title"
        className="bg-card text-card-foreground flex flex-col gap-3 rounded-lg border p-4"
      >
        <div className="flex flex-col gap-1">
          <h2 id="passkey-nudge-title" className="text-label">
            Đăng nhập nhanh hơn bằng passkey
          </h2>
          <p className="text-body text-muted-foreground">
            Dùng vân tay, khuôn mặt hoặc mã khóa màn hình thay mật khẩu.
          </p>
        </div>
        <NoticeAlert notice={notice} reauthRedirectTo={pathname} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={isPending} onClick={() => void add()}>
            {isPending ? 'Đang tạo…' : 'Tạo passkey'}
          </Button>
          <Button variant="ghost" onClick={later}>
            Để sau
          </Button>
        </div>
      </section>
    </div>
  )
}
