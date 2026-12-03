import { useState } from 'react'
import { NoticeAlert, toErrorNotice, useSession } from '@/entities/session'
import { env } from '@/shared/config'
import {
  toAuthErrorMessage,
  useActionNotice,
  useOneTimeSearchParams,
  type Notice,
} from '@/shared/lib'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  GoogleIcon,
  LoadErrorAlert,
  Skeleton,
} from '@/shared/ui'
import {
  LINK_FAILED_MESSAGE,
  LINKED_MESSAGE,
  ONLY_SIGN_IN_METHOD_MESSAGE,
  toLinkErrorMessage,
  toUnlinkErrorMessage,
  UNLINKED_MESSAGE,
} from '../model/messages'
import {
  useLinkedAccountsQuery,
  useLinkGoogle,
  useUnlinkGoogle,
} from '../model/use-linked-accounts'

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
  const { notice, run } = useActionNotice(useRedirectNotice())

  const google = accounts.data?.google ?? null
  const canUnlink = accounts.data?.hasPassword ?? false

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tài khoản liên kết</CardTitle>
        <CardDescription>Đăng nhập TOX bằng tài khoản khác.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <NoticeAlert notice={notice} reauthRedirectTo="/settings/security" />

        {accounts.isPending && <Skeleton className="h-12 w-full" />}

        {accounts.isError && (
          <LoadErrorAlert
            onRetry={() => void accounts.refetch()}
            retrying={accounts.isFetching}
          >
            Không tải được tài khoản liên kết.
          </LoadErrorAlert>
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
                    void run('link', () => linkGoogle.mutateAsync(), {
                      onError: (err) =>
                        toErrorNotice(
                          err,
                          toAuthErrorMessage(err, LINK_FAILED_MESSAGE),
                        ),
                    })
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
                      {
                        onError: (err) =>
                          toErrorNotice(err, toUnlinkErrorMessage(err)),
                        done: UNLINKED_MESSAGE,
                      },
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
