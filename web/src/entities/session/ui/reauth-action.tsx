import { useNavigate } from 'react-router'
import { useInFlightGuard } from '@/shared/lib'
import { Button } from '@/shared/ui'
import { useSignOut } from '../model/use-session'

/** Câu mời đăng nhập lại khi server trả 403 `SESSION_NOT_FRESH`; đi cùng `<ReauthAction />`. */
export const REAUTH_MESSAGE = 'Vì an toàn, hãy đăng nhập lại để tiếp tục.'

/**
 * Nút "Đăng nhập lại" (đặt trong `FormAlert action`): đăng xuất rồi sang `/login?redirectTo=…`, để đăng nhập xong
 * quay về đúng trang với một phiên mới (fresh).
 */
export function ReauthAction({ redirectTo }: { redirectTo: string }) {
  const signOut = useSignOut()
  const navigate = useNavigate()
  const guard = useInFlightGuard()

  function signInAgain() {
    // guard chặn lần bấm thứ hai trước khi nút kịp render `disabled`
    void guard('sign-out', async () => {
      try {
        await signOut.mutateAsync()
      } catch {
        // Đăng xuất lỗi thì vẫn sang /login: phiên cũ không dùng được cho thao tác này nữa
      }
      await navigate(`/login?${new URLSearchParams({ redirectTo })}`, {
        replace: true,
      })
    })
  }

  return (
    <Button
      variant="link"
      className="h-auto p-0"
      disabled={signOut.isPending}
      onClick={signInAgain}
    >
      {signOut.isPending ? 'Đang đăng xuất…' : 'Đăng nhập lại'}
    </Button>
  )
}
