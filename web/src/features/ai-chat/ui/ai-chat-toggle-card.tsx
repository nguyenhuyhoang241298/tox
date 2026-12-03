import { NoticeAlert, toErrorNotice, useSession } from '@/entities/session'
import { toRateLimitedOr, useActionNotice } from '@/shared/lib'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Switch,
} from '@/shared/ui'
import { AI_CHAT_COPY } from '../model/messages'
import { useSetAiChatEnabled } from '../model/use-set-ai-chat-enabled'

const SAVE_FAILED_MESSAGE = 'Không lưu được cài đặt. Vui lòng thử lại.'

/** Cài đặt › Trợ lý AI: công tắc hiện/ẩn bong bóng chat. Giá trị lấy từ phiên nên lỗi tự trả công tắc về cũ. */
export function AiChatToggleCard() {
  const { user } = useSession()
  const setEnabled = useSetAiChatEnabled()
  const { notice, run } = useActionNotice()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{AI_CHAT_COPY.settings.cardTitle}</CardTitle>
        <CardDescription>
          {AI_CHAT_COPY.settings.cardDescription}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <NoticeAlert notice={notice} reauthRedirectTo="/settings/ai" />
        <div className="flex items-center gap-3">
          <Switch
            aria-label={AI_CHAT_COPY.settings.switchLabel}
            checked={user?.aiChatEnabled ?? true}
            disabled={setEnabled.isPending}
            onCheckedChange={(checked) =>
              void run('toggle', () => setEnabled.mutateAsync(checked), {
                onError: (err) =>
                  toErrorNotice(err, toRateLimitedOr(err, SAVE_FAILED_MESSAGE)),
              })
            }
          />
          {setEnabled.isPending && (
            <span className="text-label text-muted-foreground">
              {AI_CHAT_COPY.settings.saving}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
