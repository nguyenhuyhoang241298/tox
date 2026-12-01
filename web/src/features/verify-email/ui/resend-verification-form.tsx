import { useState, type FormEvent } from 'react'
import { z } from 'zod'
import { toResendErrorMessage, useResendVerificationEmail } from '@/shared/lib'
import { Button, FormAlert, FormField, Input } from '@/shared/ui'

const emailSchema = z.email()

export function ResendVerificationForm() {
  const resend = useResendVerificationEmail()
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setSent(false)
    const parsed = emailSchema.safeParse(email.trim())
    if (!parsed.success) {
      setFieldError('Email không hợp lệ')
      return
    }
    setFieldError(undefined)
    try {
      await resend.mutateAsync(parsed.data)
      setSent(true)
    } catch (err) {
      setFormError(toResendErrorMessage(err))
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormField id="resend-email" label="Email" error={fieldError}>
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </FormField>
      <Button type="submit" disabled={resend.isPending}>
        Gửi lại link
      </Button>
      {sent && (
        <p role="status" className="text-label text-muted-foreground">
          Nếu email này có tài khoản chưa xác minh, chúng tôi đã gửi link mới.
        </p>
      )}
      {formError && <FormAlert>{formError}</FormAlert>}
    </form>
  )
}
