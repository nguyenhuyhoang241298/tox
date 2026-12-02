import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { CAPTCHA_PENDING_LABEL, useCaptcha } from '@/shared/lib'
import {
  Button,
  CaptchaField,
  FormAlert,
  FormField,
  Input,
  PasswordInput,
} from '@/shared/ui'
import {
  lockedMessage,
  toSignInError,
  type SignInErrorView,
} from '../model/errors'
import { signInSchema, type SignInValues } from '../model/schema'
import { useSignIn } from '../model/use-sign-in'
import { UnverifiedNotice } from './unverified-notice'

interface SignInFormProps {
  /** Tiêu đề của form (h1 + mô tả). */
  header?: ReactNode
  /** Nội dung giữa tiêu đề và form (vd. nút Google, báo lỗi đăng nhập Google). */
  aboveForm?: ReactNode
  /** Gọi sau khi đăng nhập thành công; trang quyết định chuyển tới đâu. */
  onSignedIn: () => void | Promise<void>
}

export function SignInForm({ header, aboveForm, onSignedIn }: SignInFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { email: '', password: '' },
  })
  const signIn = useSignIn()
  const captcha = useCaptcha()
  // Khóa nút từ lúc bấm (kể cả lúc đang kiểm tra dữ liệu) tới khi API trả về: tránh gửi 2 lần
  const busy = isSubmitting || signIn.isPending
  const [formError, setFormError] = useState<Exclude<
    SignInErrorView,
    { kind: 'unverified' }
  > | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setUnverifiedEmail(null)
    try {
      await captcha.submit((captchaToken) =>
        signIn.mutateAsync({ ...values, captchaToken }),
      )
    } catch (err) {
      const view = toSignInError(err)
      // Lỗi chung ở cấp form, không gắn vào ô nào: không gợi ý email hay mật khẩu sai
      if (view.kind === 'unverified') setUnverifiedEmail(values.email)
      else setFormError(view)
      return
    }
    try {
      await onSignedIn()
    } catch (err) {
      // Đã đăng nhập nhưng chuyển trang/tải session lỗi: báo thay vì để promise lỗi trôi đi
      const view = toSignInError(err)
      if (view.kind !== 'unverified') setFormError(view)
    }
  })

  return (
    <>
      {header}
      {aboveForm}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError?.kind === 'message' && (
          <FormAlert>{formError.message}</FormAlert>
        )}
        {formError?.kind === 'locked' && (
          <FormAlert
            action={
              <Button asChild variant="link" className="h-auto p-0">
                <Link to={ROUTES.forgotPassword}>Đặt lại mật khẩu</Link>
              </Button>
            }
          >
            {lockedMessage(formError.minutes)}
          </FormAlert>
        )}
        <FormField id="email" label="Email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="username webauthn"
            {...register('email')}
          />
        </FormField>
        <FormField
          id="password"
          label="Mật khẩu"
          error={errors.password?.message}
        >
          <PasswordInput
            autoComplete="current-password"
            {...register('password')}
          />
        </FormField>
        <Button asChild variant="link" className="h-auto self-start p-0">
          <Link to={ROUTES.forgotPassword}>Quên mật khẩu?</Link>
        </Button>
        {unverifiedEmail && (
          <UnverifiedNotice key={unverifiedEmail} email={unverifiedEmail} />
        )}
        <CaptchaField captcha={captcha} />
        <Button type="submit" disabled={busy || !captcha.token}>
          {busy
            ? 'Đang đăng nhập…'
            : captcha.token
              ? 'Đăng nhập'
              : CAPTCHA_PENDING_LABEL}
        </Button>
        <p className="text-body text-muted-foreground">
          Chưa có tài khoản?{' '}
          <Button asChild variant="link" className="h-auto p-0">
            <Link to={ROUTES.register}>Đăng ký</Link>
          </Button>
        </p>
      </form>
    </>
  )
}
