import { env } from '@/shared/config'
import { toAuthErrorMessage } from '@/shared/lib'
import { Button, FormAlert, Separator } from '@/shared/ui'
import { GOOGLE_SIGN_IN_FAILED_MESSAGE } from '../model/errors'
import { useGoogleSignIn } from '../model/use-google-sign-in'

/** Chữ "G" của Google, một màu theo chữ của nút (không hardcode màu, xem check:tokens). */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.71 14.54 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51Z" />
    </svg>
  )
}

/**
 * Nút "Tiếp tục với Google" kèm dòng "hoặc" ngăn với form email, dùng ở /login và /register.
 * Ẩn cả hai khi web build không bật Google.
 */
export function GoogleSignInButton({
  redirectTo,
}: {
  /** Đường dẫn nội bộ (đã qua `safeRedirect`) để về sau khi đăng nhập; mặc định "/". */
  redirectTo?: string
}) {
  const { mutation, start } = useGoogleSignIn(redirectTo)
  if (!env.VITE_GOOGLE_ENABLED) return null
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="secondary"
        disabled={mutation.isPending}
        onClick={start}
      >
        <GoogleIcon />
        {mutation.isPending ? 'Đang chuyển tới Google…' : 'Tiếp tục với Google'}
      </Button>
      {mutation.isError && (
        <FormAlert>
          {toAuthErrorMessage(mutation.error, GOOGLE_SIGN_IN_FAILED_MESSAGE)}
        </FormAlert>
      )}
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Separator />
        </div>
        <span className="text-label text-muted-foreground">hoặc</span>
        <div className="flex-1">
          <Separator />
        </div>
      </div>
    </div>
  )
}
