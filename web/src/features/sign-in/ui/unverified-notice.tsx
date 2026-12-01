import { MailWarning } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/shared/ui'
import { toResendMessage } from '../model/errors'
import { useResendVerification } from '../model/use-resend-verification'
import { FormAlert } from './form-alert'

/** Đúng mật khẩu nhưng email chưa xác minh: giải thích và cho gửi lại link (không tự gửi). */
export function UnverifiedNotice({ email }: { email: string }) {
  const resend = useResendVerification()
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onResend() {
    setSent(false)
    setError(null)
    try {
      await resend.mutateAsync(email)
      setSent(true)
    } catch (err) {
      setError(toResendMessage(err))
    }
  }

  return (
    <div
      role="status"
      className="bg-warning-soft text-foreground flex flex-col gap-3 rounded-md p-4"
    >
      <div className="flex items-start gap-2">
        <MailWarning
          aria-hidden
          strokeWidth={1.75}
          className="text-warning mt-0.5 size-5 shrink-0"
        />
        <div className="flex flex-col gap-1">
          <p className="text-body font-semibold">Email chưa được xác minh</p>
          <p className="text-label">
            Mở link trong thư chúng tôi đã gửi tới {email} để kích hoạt tài
            khoản.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        onClick={onResend}
        disabled={resend.isPending}
      >
        Gửi lại link xác minh
      </Button>
      {sent && (
        <p className="text-label">Đã gửi link mới, kiểm tra hộp thư của bạn.</p>
      )}
      {error && <FormAlert>{error}</FormAlert>}
    </div>
  )
}
