import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { authClient } from '@/shared/api'
import { ROUTES } from '@/shared/config'
import { Button, FormField, Input, PasswordInput } from '@/shared/ui'
import { toSignUpErrorMessage } from '../model/errors'
import { signUpSchema, type SignUpValues } from '../model/schema'
import { useSignUp } from '../model/use-sign-up'
import { PasswordStrengthMeter } from './password-strength-meter'
import { SignUpSuccess } from './sign-up-success'

interface SignUpFormProps {
  /** Tiêu đề của form (h1 + mô tả), chỉ hiện khi đang ở form; màn hình gửi thành công có h1 riêng. */
  header?: ReactNode
}

export function SignUpForm({ header }: SignUpFormProps) {
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { name: '', email: '', password: '' },
  })
  const signUp = useSignUp()
  // Khóa nút từ lúc bấm (kể cả lúc đang kiểm tra dữ liệu) tới khi API trả về: tránh gửi 2 lần
  const busy = isSubmitting || signUp.isPending
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const password = useWatch({ control, name: 'password' })
  // Bấm "Đổi email khác": quay lại form và đưa focus vào ô email
  const focusEmailOnReturn = useRef(false)

  useEffect(() => {
    if (sentTo || !focusEmailOnReturn.current) return
    focusEmailOnReturn.current = false
    setFocus('email')
  }, [sentTo, setFocus])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await signUp.mutateAsync(values)
      setSentTo(values.email)
    } catch (err) {
      const { field, message } = toSignUpErrorMessage(err)
      if (field)
        setError(field, { type: 'server', message }, { shouldFocus: true })
      else setFormError(message)
    }
  })

  if (sentTo) {
    return (
      <SignUpSuccess
        email={sentTo}
        onResend={async () => {
          const { error } = await authClient.sendVerificationEmail({
            email: sentTo,
            callbackURL: '/',
          })
          if (error) throw { code: error.code, status: error.status }
        }}
        onChangeEmail={() => {
          focusEmailOnReturn.current = true
          setSentTo(null)
        }}
      />
    )
  }

  return (
    <>
      {header}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && (
          <p
            role="alert"
            className="bg-danger-soft text-danger text-label flex items-start gap-2 rounded-md p-3"
          >
            <CircleAlert
              aria-hidden
              strokeWidth={1.75}
              className="mt-px size-4 shrink-0"
            />
            <span>{formError}</span>
          </p>
        )}
        <FormField id="name" label="Họ và tên" error={errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </FormField>
        <FormField id="email" label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </FormField>
        <div className="flex flex-col gap-2">
          <FormField
            id="password"
            label="Mật khẩu"
            description="Ít nhất 12 ký tự. Nên dùng cụm từ dễ nhớ."
            error={errors.password?.message}
          >
            <PasswordInput
              autoComplete="new-password"
              {...register('password')}
            />
          </FormField>
          <PasswordStrengthMeter password={password} />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </Button>
        <p className="text-body text-muted-foreground">
          Đã có tài khoản?{' '}
          <Button asChild variant="link" className="h-auto p-0">
            <Link to={ROUTES.login}>Đăng nhập</Link>
          </Button>
        </p>
      </form>
    </>
  )
}
