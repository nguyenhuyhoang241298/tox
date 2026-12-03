import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession, useSignOut } from '@/entities/session'
import { env } from '@/shared/config'
import {
  toAuthErrorMessage,
  useInFlightGuard,
  useOneTimeSearchParams,
} from '@/shared/lib'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormAlert,
  GoogleIcon,
  Skeleton,
} from '@/shared/ui'
import {
  isSessionNotFresh,
  LINK_FAILED_MESSAGE,
  LINKED_MESSAGE,
  ONLY_SIGN_IN_METHOD_MESSAGE,
  REAUTH_MESSAGE,
  toLinkErrorMessage,
  toUnlinkErrorMessage,
  UNLINKED_MESSAGE,
} from '../model/messages'
import {
  useLinkedAccountsQuery,
  useLinkGoogle,
  useUnlinkGoogle,
} from '../model/use-linked-accounts'

type Notice = { variant: 'error' | 'success'; text: string; reauth?: boolean }

const REAUTH_URL = `/login?${new URLSearchParams({ redirectTo: '/settings/security' })}`

/** Kết quả Google chuyển về (`?linked=google` / `?error=<mã>`), đọc một lần rồi xóa khỏi URL. */
function useRedirectNotice(): Notice | null {
  const { linked, error } = useOneTimeSearchParams(
    ['linked', 'error'],
    ['error_description'],
  )
  const [notice] = useState<Notice | null>(() => {
    if (error) return { variant: 'error', text: toLinkErrorMessage(error) }
    if (linked === 'google') return { variant: 'success', text: LINKED_MESSAGE }
    return null
  })
  return notice
}

/** Khối "Tài khoản liên kết" trong Cài đặt › Bảo mật (AUTH-33). Ẩn khi web build không bật Google. */
export function LinkedAccountsCard() {
  if (!env.VITE_GOOGLE_ENABLED) return null
  return <LinkedAccountsCardContent />
}

function LinkedAccountsCardContent() {
  const { user } = useSession()
  const accounts = useLinkedAccountsQuery(user?.id ?? null)
  const linkGoogle = useLinkGoogle()
  const unlinkGoogle = useUnlinkGoogle()
  const signOut = useSignOut()
  const navigate = useNavigate()
  const guard = useInFlightGuard()
  const redirectNotice = useRedirectNotice()
  const [notice, setNotice] = useState<Notice | null>(redirectNotice)

  async function run(
    key: string,
    call: () => Promise<void>,
    toError: (err: unknown) => string,
    done?: string,
  ) {
    const sending = guard(key, call)
    if (!sending) return
    setNotice(null)
    try {
      await sending
      if (done) setNotice({ variant: 'success', text: done })
    } catch (err) {
      setNotice(
        isSessionNotFresh(err)
          ? { variant: 'error', text: REAUTH_MESSAGE, reauth: true }
          : { variant: 'error', text: toError(err) },
      )
    }
  }

  function signInAgain() {
    // guard chặn lần bấm thứ hai trước khi nút kịp render `disabled`
    void guard('sign-out', async () => {
      try {
        await signOut.mutateAsync()
      } catch {
        // Đăng xuất lỗi thì vẫn sang /login: phiên cũ không dùng được cho thao tác này nữa
      }
      await navigate(REAUTH_URL, { replace: true })
    })
  }

  const google = accounts.data?.google ?? null
  const canUnlink = accounts.data?.hasPassword ?? false

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tài khoản liên kết</CardTitle>
        <CardDescription>Đăng nhập TOX bằng tài khoản khác.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {notice && (
          <FormAlert
            variant={notice.variant}
            action={
              notice.reauth ? (
                <Button
                  variant="link"
                  className="h-auto p-0"
                  disabled={signOut.isPending}
                  onClick={signInAgain}
                >
                  {signOut.isPending ? 'Đang đăng xuất…' : 'Đăng nhập lại'}
                </Button>
              ) : undefined
            }
          >
            {notice.text}
          </FormAlert>
        )}

        {accounts.isPending && <Skeleton className="h-12 w-full" />}

        {accounts.isError && (
          <FormAlert
            action={
              <Button
                variant="link"
                className="h-auto p-0"
                onClick={() => void accounts.refetch()}
                disabled={accounts.isFetching}
              >
                Thử lại
              </Button>
            }
          >
            Không tải được tài khoản liên kết.
          </FormAlert>
        )}

        {accounts.isSuccess && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground flex size-5 shrink-0 [&_svg]:size-5">
                <GoogleIcon />
              </span>
              <span className="text-label flex-1">Google</span>
              <Badge variant={google ? 'primary' : 'neutral'}>
                {google ? 'Đã liên kết' : 'Chưa liên kết'}
              </Badge>
              {!google && (
                <Button
                  variant="secondary"
                  disabled={linkGoogle.isPending}
                  onClick={() =>
                    void run(
                      'link',
                      () => linkGoogle.mutateAsync(),
                      (err) => toAuthErrorMessage(err, LINK_FAILED_MESSAGE),
                    )
                  }
                >
                  {linkGoogle.isPending
                    ? 'Đang chuyển tới Google…'
                    : 'Liên kết'}
                </Button>
              )}
              {google && canUnlink && (
                <Button
                  variant="secondary"
                  disabled={unlinkGoogle.isPending}
                  onClick={() =>
                    void run(
                      'unlink',
                      () => unlinkGoogle.mutateAsync(google.accountId),
                      toUnlinkErrorMessage,
                      UNLINKED_MESSAGE,
                    )
                  }
                >
                  {unlinkGoogle.isPending
                    ? 'Đang hủy liên kết…'
                    : 'Hủy liên kết'}
                </Button>
              )}
            </div>
            {google && !canUnlink && (
              <p className="text-caption text-muted-foreground">
                {ONLY_SIGN_IN_METHOD_MESSAGE}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
