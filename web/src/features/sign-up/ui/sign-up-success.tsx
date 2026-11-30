import { MailCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/shared/ui'
import { toResendErrorMessage } from '../model/errors'

const COOLDOWN_SECONDS = 60

interface SignUpSuccessProps {
  email: string
  onResend: () => Promise<void>
  onChangeEmail: () => void
}

export function SignUpSuccess({
  email,
  onResend,
  onChangeEmail,
}: SignUpSuccessProps) {
  const [cooldown, setCooldown] = useState(0)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Màn hình thay cho form: đưa focus tới tiêu đề để trình đọc màn hình đọc trạng thái mới
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function resend() {
    setSending(true)
    setError(null)
    try {
      await onResend()
      setSent(true)
      setCooldown(COOLDOWN_SECONDS)
    } catch (err) {
      setSent(false)
      setError(toResendErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <span className="bg-success-soft text-success flex size-11 items-center justify-center rounded-md">
        <MailCheck aria-hidden strokeWidth={1.75} className="size-6" />
      </span>
      <h1 ref={headingRef} tabIndex={-1} className="text-h1 outline-none">
        Kiểm tra email của bạn
      </h1>
      <p className="text-body" role="status">
        Đã gửi link kích hoạt tới <strong className="break-all">{email}</strong>
        . Link có hiệu lực 24 giờ.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={resend}
          disabled={sending || cooldown > 0}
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
    </div>
  )
}
