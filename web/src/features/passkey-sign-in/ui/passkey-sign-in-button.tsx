import { useEffect, useRef } from 'react'
import {
  isPasskeyCancel,
  isWebAuthnSupported,
  toRateLimitedOr,
  useInFlightGuard,
} from '@/shared/lib'
import { Button, FormAlert } from '@/shared/ui'
import { usePasskeySignIn } from '../model/use-passkey-sign-in'

export const PASSKEY_SIGN_IN_FAILED_MESSAGE =
  'Không đăng nhập được bằng passkey. Hãy thử lại hoặc dùng mật khẩu.'

/**
 * Nút "Đăng nhập bằng passkey" cho /login. Khi mount còn chạy autofill một lần (conditional mediation) nếu trình
 * duyệt hỗ trợ: lỗi của autofill không bao giờ hiện, và autofill treo không khóa nút hay form mật khẩu
 * (nó dùng mutation riêng; bấm nút thì ceremony mới tự hủy cái đang treo). Không có WebAuthn thì không render gì.
 */
export function PasskeySignInButton({
  onSignedIn,
}: {
  onSignedIn: () => Promise<void>
}) {
  const supported = isWebAuthnSupported()
  const manual = usePasskeySignIn()
  const autofill = usePasskeySignIn()
  const guard = useInFlightGuard()
  const autofillStarted = useRef(false)

  useEffect(() => {
    // Ref chặn lần chạy thứ hai của StrictMode (và mọi lần chạy lại effect).
    if (!supported || autofillStarted.current) return
    autofillStarted.current = true
    void (async () => {
      const available =
        await window.PublicKeyCredential.isConditionalMediationAvailable?.()
      if (available) {
        autofill.mutate(
          { autoFill: true },
          {
            // TanStack Query bỏ qua promise do onSuccess trả về: tự nuốt lỗi như nút bấm, kẻo thành unhandled rejection
            onSuccess: () => onSignedIn().catch(() => {}),
          },
        )
      }
    })().catch(() => {})
    // Chỉ chạy một lần khi mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!supported) return null

  function start() {
    void guard('passkey-sign-in', () =>
      manual
        .mutateAsync({})
        .then(() => onSignedIn())
        .catch(() => {}),
    )
  }

  const showError = manual.isError && !isPasskeyCancel(manual.error)

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="secondary"
        disabled={manual.isPending}
        onClick={start}
      >
        {manual.isPending ? 'Đang chờ passkey…' : 'Đăng nhập bằng passkey'}
      </Button>
      {showError && (
        <FormAlert>
          {toRateLimitedOr(manual.error, PASSKEY_SIGN_IN_FAILED_MESSAGE)}
        </FormAlert>
      )}
    </div>
  )
}
