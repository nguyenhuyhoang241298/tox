import { CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import { Button, FormField, PasswordInput } from '@/shared/ui'
import { toVerifyFailure } from '../model/errors'
import { useVerifyEmail } from '../model/use-verify-email'
import { ResendVerificationForm } from './resend-verification-form'

type Stage = 'form' | 'already-verified' | 'token-invalid'

const HEADINGS: Record<Stage, string> = {
  form: 'Kích hoạt tài khoản',
  'already-verified': 'Email của bạn đã được xác minh.',
  'token-invalid': 'Link đã hết hạn hoặc không hợp lệ.',
}

export function VerifyEmailPanel({ token }: { token: string }) {
  const verify = useVerifyEmail()
  const { refetch } = useSession()
  const navigate = useNavigate()
  const [stage, setStage] = useState<Stage>('form')
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [stage])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setPasswordError(undefined)
    setFormError(null)
    if (!password) {
      setPasswordError('Vui lòng nhập mật khẩu')
      return
    }
    try {
      const { alreadyVerified } = await verify.mutateAsync({ token, password })
      if (alreadyVerified) {
        setStage('already-verified')
        return
      }
      await refetch()
      await navigate(ROUTES.home, { replace: true })
    } catch (err) {
      const failure = toVerifyFailure(err)
      if (failure.kind === 'invalid-password') setPasswordError(failure.message)
      else if (failure.kind === 'token') setStage('token-invalid')
      else setFormError(failure.message)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 ref={headingRef} tabIndex={-1} className="text-h1 outline-none">
        {HEADINGS[stage]}
      </h1>
      {stage === 'form' && (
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
          <FormField
            id="verify-password"
            label="Mật khẩu bạn vừa đặt"
            error={passwordError}
          >
            <PasswordInput
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </FormField>
          <Button type="submit" disabled={verify.isPending}>
            Kích hoạt tài khoản
          </Button>
        </form>
      )}
      {stage === 'already-verified' && (
        <Button asChild>
          <Link to={ROUTES.home}>Về trang chủ</Link>
        </Button>
      )}
      {stage === 'token-invalid' && (
        <>
          <p className="text-body text-muted-foreground">
            Nhập email để nhận link kích hoạt mới.
          </p>
          <ResendVerificationForm />
        </>
      )}
    </div>
  )
}
