import { Monitor, Smartphone, Tablet } from 'lucide-react'
import { useSession } from '@/entities/session'
import {
  describeUserAgent,
  formatTimeAgo,
  toAuthErrorMessage,
  useActionNotice,
  type DeviceKind,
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
  LoadErrorAlert,
  Separator,
  Skeleton,
} from '@/shared/ui'
import {
  type SessionItem,
  usePendingRevokeTokens,
  useRevokeOtherSessions,
  useRevokeSession,
  useSessionsQuery,
} from '../model/use-sessions'

const PENDING_LABEL = 'Đang đăng xuất…'
const REVOKE_FAILED = 'Không đăng xuất được thiết bị. Vui lòng thử lại.'

const DEVICE_ICONS: Record<DeviceKind, typeof Monitor> = {
  desktop: Monitor,
  phone: Smartphone,
  tablet: Tablet,
}

/** Phiên hiện tại lên đầu, còn lại theo hoạt động gần nhất. */
function orderSessions(
  sessions: SessionItem[],
  currentId: string | null,
): SessionItem[] {
  return [...sessions].sort((a, b) => {
    if (a.id === currentId) return -1
    if (b.id === currentId) return 1
    return b.updatedAt.getTime() - a.updatedAt.getTime()
  })
}

/** Khối "Phiên đăng nhập" trong Cài đặt › Bảo mật (AUTH-19). */
export function SessionsCard() {
  const { sessionId } = useSession()
  const sessions = useSessionsQuery(sessionId)
  const revoke = useRevokeSession()
  const revokeOthers = useRevokeOtherSessions()
  const pendingTokens = usePendingRevokeTokens()
  const { notice, run: runAction } = useActionNotice()

  function run(key: string, call: () => Promise<void>, done: string) {
    return runAction(key, call, {
      done,
      onError: (err) => ({
        variant: 'error',
        text: toAuthErrorMessage(err, REVOKE_FAILED),
      }),
    })
  }

  const ordered = orderSessions(sessions.data ?? [], sessionId)
  const hasOthers = ordered.some((s) => s.id !== sessionId)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Phiên đăng nhập</CardTitle>
        <CardDescription>
          Các thiết bị đang đăng nhập vào tài khoản của bạn.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {notice && (
          <FormAlert variant={notice.variant}>{notice.text}</FormAlert>
        )}

        {sessions.isPending && (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}

        {sessions.isError && (
          <LoadErrorAlert
            onRetry={() => void sessions.refetch()}
            retrying={sessions.isFetching}
          >
            Không tải được danh sách phiên.
          </LoadErrorAlert>
        )}

        {sessions.isSuccess && (
          <ul className="flex flex-col">
            {ordered.map((item, index) => {
              const current = item.id === sessionId
              const pending = pendingTokens.includes(item.token)
              const device = describeUserAgent(item.userAgent)
              const Icon = DEVICE_ICONS[device.kind]
              const activity = current
                ? 'Đang hoạt động'
                : `Hoạt động ${formatTimeAgo(item.updatedAt)}`
              return (
                <li key={item.id} className="flex flex-col">
                  {index > 0 && <Separator className="my-3" />}
                  <div className="flex items-center gap-3">
                    <Icon
                      aria-hidden
                      strokeWidth={1.75}
                      className="text-muted-foreground size-5 shrink-0"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="text-label truncate">
                        {device.label}
                      </span>
                      <span className="text-caption text-muted-foreground truncate">
                        {item.ipAddress
                          ? `${item.ipAddress} · ${activity}`
                          : activity}
                      </span>
                    </div>
                    {current ? (
                      <Badge variant="primary">Thiết bị này</Badge>
                    ) : (
                      <Button
                        variant="secondary"
                        disabled={pending}
                        onClick={() =>
                          void run(
                            `revoke:${item.token}`,
                            () => revoke.mutateAsync(item.token),
                            'Đã đăng xuất thiết bị.',
                          )
                        }
                      >
                        {pending ? PENDING_LABEL : 'Đăng xuất'}
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {sessions.isSuccess && hasOthers && (
          <Button
            variant="secondary"
            className="self-start"
            disabled={revokeOthers.isPending}
            onClick={() =>
              void run(
                'revoke-others',
                () => revokeOthers.mutateAsync(),
                'Đã đăng xuất khỏi các thiết bị khác.',
              )
            }
          >
            {revokeOthers.isPending
              ? PENDING_LABEL
              : 'Đăng xuất khỏi các thiết bị khác'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
