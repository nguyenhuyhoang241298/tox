import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import {
  FRESH_SESSION_MS,
  isSessionFresh,
  NoticeAlert,
  useSession,
} from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { isPlatformAuthenticatorAvailable, useNow } from '@/shared/lib'
import { Button, FormAlert } from '@/shared/ui'
import { NUDGE_ADDED_MESSAGE } from '../model/messages'
import { isNudgeSnoozed, snoozeNudge } from '../model/nudge-storage'
import { useAddPasskeyAction } from '../model/use-add-passkey-action'
import { usePasskeysQuery } from '../model/use-passkeys'

const PLATFORM_QUERY_KEY = ['webauthn', 'platform-authenticator'] as const
/** Câu báo tạo xong hiện bao lâu rồi lời mời ẩn hẳn. */
const DONE_VISIBLE_MS = 5_000

/**
 * Lời mời tạo passkey ở đầu nội dung `AppShell` (AUTH-44): chỉ hiện khi máy có authenticator tích hợp, phiên còn
 * fresh (vừa đăng nhập), user chưa có passkey, chưa chọn "Để sau" trong 30 ngày và không ở trang Bảo mật.
 * Không hiện gì cho tới khi các kiểm tra bất đồng bộ xong, để khỏi nháy. Tự ẩn đúng lúc phiên hết fresh (bấm tạo lúc
 * đó sẽ bị 403). Tạo xong thì thay các nút bằng câu báo ngắn, ẩn sau 5 giây hoặc khi chuyển trang.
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
  // Trang lúc tạo xong; khác `null` là đang báo thành công (không còn nút nào để bấm lần nữa)
  const [donePath, setDonePath] = useState<string | null>(null)
  const now = useNow(
    sessionCreatedAt && new Date(sessionCreatedAt.getTime() + FRESH_SESSION_MS),
  )

  useEffect(() => {
    if (donePath === null) return
    const id = setTimeout(() => setDismissed(true), DONE_VISIBLE_MS)
    return () => clearTimeout(id)
  }, [donePath])

  if (donePath !== null) {
    // Chuyển trang thì ẩn hẳn (quay lại trang cũ cũng không hiện lại): cập nhật state ngay trong lúc render
    if (pathname !== donePath && !dismissed) setDismissed(true)
    if (dismissed || pathname !== donePath) return null
    return (
      <NudgeCard>
        <FormAlert variant="success">{NUDGE_ADDED_MESSAGE}</FormAlert>
      </NudgeCard>
    )
  }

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

  async function create() {
    if (await add()) setDonePath(pathname)
  }

  return (
    <NudgeCard>
      <NoticeAlert notice={notice} reauthRedirectTo={pathname} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={isPending} onClick={() => void create()}>
          {isPending ? 'Đang tạo…' : 'Tạo passkey'}
        </Button>
        <Button variant="ghost" onClick={later}>
          Để sau
        </Button>
      </div>
    </NudgeCard>
  )
}

function NudgeCard({ children }: { children: ReactNode }) {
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
        {children}
      </section>
    </div>
  )
}
