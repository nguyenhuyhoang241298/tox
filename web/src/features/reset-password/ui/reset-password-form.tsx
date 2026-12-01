import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import {
  Button,
  CardDescription,
  CardHeader,
  FormAlert,
  FormField,
  PasswordInput,
  PasswordStrengthMeter,
  StatusPanel,
} from '@/shared/ui'
import { toResetPasswordError } from '../model/errors'
import { resetPasswordSchema, type ResetPasswordValues } from '../model/schema'
import { useResetPassword } from '../model/use-reset-password'
import { ResetLinkInvalid } from './reset-link-invalid'

export function ResetPasswordForm({ token }: { token: string }) {
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { newPassword: '' },
  })
  const resetPassword = useResetPassword()
  const { refetch } = useSession()
  // Khóa nút từ lúc bấm (kể cả lúc đang kiểm tra dữ liệu) tới khi API trả về: tránh gửi 2 lần
  const busy = isSubmitting || resetPassword.isPending
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [tokenInvalid, setTokenInvalid] = useState(false)
  const password = useWatch({ control, name: 'newPassword' })

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError(null)
    try {
      await resetPassword.mutateAsync({ token, newPassword })
    } catch (err) {
      const error = toResetPasswordError(err)
      if (error.kind === 'token') setTokenInvalid(true)
      else if (error.kind === 'field')
        setError(
          'newPassword',
          { type: 'server', message: error.message },
          { shouldFocus: true },
        )
      else setFormError(error.message)
      return
    }
    // Mật khẩu đã đổi: hiện màn hình thành công ngay, không chờ cập nhật session (refetch treo hoặc lỗi
    // không được giữ người dùng ở form). Server đã thu hồi mọi phiên nên chỉ cần làm mới session phía client.
    setDone(true)
    refetch().catch(() => {})
  })

  if (tokenInvalid) {
    return (
      <ResetLinkInvalid message="Link đặt lại đã hết hạn hoặc đã được dùng." />
    )
  }

  if (done) {
    return (
      <StatusPanel
        icon={<CircleCheck aria-hidden strokeWidth={1.75} className="size-6" />}
        title="Đã đặt mật khẩu mới"
      >
        <p className="text-body" role="status">
          Đã đặt mật khẩu mới. Mọi thiết bị đã được đăng xuất.
        </p>
        <Button asChild className="self-start">
          <Link to={ROUTES.login}>Đăng nhập</Link>
        </Button>
      </StatusPanel>
    )
  }

  return (
    <>
      <CardHeader>
        <h1 className="text-h1">Đặt mật khẩu mới</h1>
        <CardDescription>
          Chọn mật khẩu mới cho tài khoản TOX của bạn.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <div className="flex flex-col gap-2">
          <FormField
            id="newPassword"
            label="Mật khẩu mới"
            description="Ít nhất 12 ký tự. Nên dùng cụm từ dễ nhớ."
            error={errors.newPassword?.message}
          >
            <PasswordInput
              autoComplete="new-password"
              {...register('newPassword')}
            />
          </FormField>
          <PasswordStrengthMeter password={password} />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Đặt mật khẩu mới'}
        </Button>
      </form>
    </>
  )
}
