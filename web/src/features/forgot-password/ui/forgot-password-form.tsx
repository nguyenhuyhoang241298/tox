import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import {
  Button,
  CardDescription,
  CardHeader,
  FormAlert,
  FormField,
  Input,
  StatusPanel,
} from '@/shared/ui'
import { toForgotPasswordError } from '../model/errors'
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from '../model/schema'
import { useRequestPasswordReset } from '../model/use-request-password-reset'

export function ForgotPasswordForm() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { email: '' },
  })
  const requestReset = useRequestPasswordReset()
  // Khóa nút từ lúc bấm (kể cả lúc đang kiểm tra dữ liệu) tới khi API trả về: tránh gửi 2 lần
  const busy = isSubmitting || requestReset.isPending
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null)
    try {
      await requestReset.mutateAsync(email)
      setSent(true)
    } catch (err) {
      setFormError(toForgotPasswordError(err))
    }
  })

  if (sent) {
    return (
      <StatusPanel
        icon={<MailCheck aria-hidden strokeWidth={1.75} className="size-6" />}
        title="Kiểm tra email của bạn"
      >
        <p className="text-body" role="status">
          Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật
          khẩu. Link hết hạn sau 30 phút.
        </p>
        <Button asChild variant="link" className="h-auto self-start p-0">
          <Link to={ROUTES.login}>Quay lại đăng nhập</Link>
        </Button>
      </StatusPanel>
    )
  }

  return (
    <>
      <CardHeader>
        <h1 className="text-h1">Quên mật khẩu</h1>
        <CardDescription>
          Nhập email đăng ký, chúng tôi sẽ gửi link để bạn đặt mật khẩu mới.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField id="email" label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </FormField>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang gửi…' : 'Gửi link đặt lại'}
        </Button>
        <p className="text-body text-muted-foreground">
          <Button asChild variant="link" className="h-auto p-0">
            <Link to={ROUTES.login}>Quay lại đăng nhập</Link>
          </Button>
        </p>
      </form>
    </>
  )
}
