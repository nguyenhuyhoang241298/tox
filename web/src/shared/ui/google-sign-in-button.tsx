import { useRef } from 'react'
import {
  GOOGLE_REDIRECTING_LABEL,
  GOOGLE_SIGN_IN_LABEL,
  toGoogleStartErrorMessage,
  useGoogleSignIn,
  useOAuthError,
  type GoogleSignInTarget,
} from '@/shared/lib'
import { Button } from './button'
import { FormAlert } from './form-alert'

/**
 * Nút "Tiếp tục với Google" kèm khung báo lỗi: lỗi khi bắt đầu luồng, hoặc lỗi Google gửi về qua `?error=`.
 * Logo G là ảnh tĩnh (màu thương hiệu của Google, không dùng token).
 */
export function GoogleSignInButton(target: GoogleSignInTarget) {
  const googleSignIn = useGoogleSignIn()
  const callbackError = useOAuthError()
  // Thành công = trình duyệt đang chuyển tới Google: vẫn khóa để không bắt đầu luồng thứ hai
  const busy = googleSignIn.isPending || googleSignIn.isSuccess
  // `isPending` cập nhật sau một nhịp: ref chặn lần bấm thứ hai trong lúc nút chưa kịp khóa (như nút đăng xuất)
  const sending = useRef(false)

  function start() {
    if (sending.current) return
    sending.current = true
    googleSignIn.mutate(target, {
      // Lỗi thì cho bấm lại; thành công thì giữ khóa vì trang đang rời đi
      onError: () => {
        sending.current = false
      },
    })
  }
  const error = googleSignIn.isError
    ? toGoogleStartErrorMessage(googleSignIn.error)
    : callbackError

  return (
    <div className="flex flex-col gap-4">
      {error && <FormAlert>{error}</FormAlert>}
      <Button type="button" variant="secondary" disabled={busy} onClick={start}>
        <img src="/brand/google-g.svg" alt="" aria-hidden className="size-5" />
        {busy ? GOOGLE_REDIRECTING_LABEL : GOOGLE_SIGN_IN_LABEL}
      </Button>
    </div>
  )
}
