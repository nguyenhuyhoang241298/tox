import { MailCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toResendErrorMessage, useResendVerificationEmail } from '@/shared/lib'
import { Button, StatusPanel } from '@/shared/ui'

const COOLDOWN_SECONDS = 60

interface SignUpSuccessProps {
  email: string
  onChangeEmail: () => void
}

export function SignUpSuccess({ email, onChangeEmail }: SignUpSuccessProps) {
  const [cooldown, setCooldown] = useState(0)
  const [sent, setSent] = useState(false)
  const resendEmail = useResendVerificationEmail()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function resend() {
    setError(null)
    try {
      await resendEmail.mutateAsync(email)
      setSent(true)
      setCooldown(COOLDOWN_SECONDS)
    } catch (err) {
      setSent(false)
      setError(toResendErrorMessage(err))
    }
  }

  return (
    <StatusPanel
      icon={<MailCheck aria-hidden strokeWidth={1.75} className="size-6" />}
      title="Kiểm tra email của bạn"
    >
      <p className="text-body" role="status">
        Đã gửi link kích hoạt tới <strong className="break-all">{email}</strong>
        . Link có hiệu lực 24 giờ.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={resend}
          disabled={resendEmail.isPending || cooldown > 0}
        >
          Gửi lại email{cooldown > 0 ? ` (${cooldown}s)` : ''}
        </Button>
        <Button variant="ghost" onClick={onChangeEmail}>
          Đổi email khác
        </Button>
      </div>
      {sent && (
        <p role="status" className="text-label text-muted-foreground">
          Đã gửi lại.
        </p>
      )}
      {error && (
        <p role="alert" className="text-label text-danger">
          {error}
        </p>
      )}
    </StatusPanel>
  )
}
