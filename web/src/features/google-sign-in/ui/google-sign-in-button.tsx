import { env } from '@/shared/config'
import { toAuthErrorMessage } from '@/shared/lib'
import { Button, FormAlert, GoogleIcon, Separator } from '@/shared/ui'
import { GOOGLE_SIGN_IN_FAILED_MESSAGE } from '../model/errors'
import { useGoogleSignIn } from '../model/use-google-sign-in'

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
