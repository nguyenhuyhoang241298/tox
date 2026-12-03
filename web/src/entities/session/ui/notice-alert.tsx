import type { Notice } from '@/shared/lib'
import { FormAlert } from '@/shared/ui'
import { ReauthAction } from './reauth-action'

/** Hiện `Notice` của card; khi `reauth` thì thêm nút "Đăng nhập lại" quay về `reauthRedirectTo`. */
export function NoticeAlert({
  notice,
  reauthRedirectTo,
}: {
  notice: Notice | null
  reauthRedirectTo: string
}) {
  if (!notice) return null
  return (
    <FormAlert
      variant={notice.variant}
      action={
        notice.reauth ? (
          <ReauthAction redirectTo={reauthRedirectTo} />
        ) : undefined
      }
    >
      {notice.text}
    </FormAlert>
  )
}
