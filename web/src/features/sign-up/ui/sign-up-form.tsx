import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { CAPTCHA_PENDING_LABEL, useCaptcha } from '@/shared/lib'
import {
  Button,
  CaptchaField,
  FormAlert,
  FormField,
  Input,
  NewPasswordField,
} from '@/shared/ui'
import { toSignUpErrorMessage } from '../model/errors'
import { signUpSchema, type SignUpValues } from '../model/schema'
import { useSignUp } from '../model/use-sign-up'
import { SignUpSuccess } from './sign-up-success'

interface SignUpFormProps {
  /** Tiêu đề của form (h1 + mô tả), chỉ hiện khi đang ở form; màn hình gửi thành công có h1 riêng. */
  header?: ReactNode
  /** Nội dung giữa tiêu đề và form (vd. nút Google, báo lỗi đăng nhập Google). */
  aboveForm?: ReactNode
}

export function SignUpForm({ header, aboveForm }: SignUpFormProps) {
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
  const captcha = useCaptcha()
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
      await captcha.submit((captchaToken) =>
        signUp.mutateAsync({ ...values, captchaToken }),
      )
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
      {aboveForm}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField id="name" label="Họ và tên" error={errors.name?.message}>
          <Input autoComplete="name" {...register('name')} />
        </FormField>
        <FormField id="email" label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </FormField>
        <NewPasswordField
          label="Mật khẩu"
          registration={register('password')}
          error={errors.password?.message}
          password={password}
        />
        <CaptchaField captcha={captcha} />
        <Button type="submit" disabled={busy || !captcha.token}>
          {busy
            ? 'Đang tạo tài khoản…'
            : captcha.token
              ? 'Tạo tài khoản'
              : CAPTCHA_PENDING_LABEL}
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
