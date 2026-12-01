import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import {
  Button,
  CardDescription,
  CardHeader,
  FormAlert,
  FormField,
  Input,
} from '@/shared/ui'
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
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Màn hình thay cho form: đưa focus tới tiêu đề để trình đọc màn hình đọc trạng thái mới
  useEffect(() => {
    if (sent) headingRef.current?.focus()
  }, [sent])

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null)
    try {
      await requestReset.mutateAsync(email)
      setSent(true)
    } catch (err) {
      const status = (err as { status?: number } | null)?.status
      setFormError(
        status === 429
          ? RATE_LIMITED_MESSAGE
          : 'Không gửi được link đặt lại. Vui lòng thử lại.',
      )
    }
  })

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <span className="bg-success-soft text-success flex size-11 items-center justify-center rounded-md">
          <MailCheck aria-hidden strokeWidth={1.75} className="size-6" />
        </span>
        <h1 ref={headingRef} tabIndex={-1} className="text-h1 outline-none">
          Kiểm tra email của bạn
        </h1>
        <p className="text-body" role="status">
          Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật
          khẩu. Link hết hạn sau 30 phút.
        </p>
        <Button asChild variant="link" className="h-auto self-start p-0">
          <Link to={ROUTES.login}>Quay lại đăng nhập</Link>
        </Button>
      </div>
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
