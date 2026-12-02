import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { useSession } from '@/entities/session'
import { ROUTES } from '@/shared/config'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormAlert,
  FormField,
  NewPasswordField,
  PasswordInput,
} from '@/shared/ui'
import { toChangePasswordError } from '../model/errors'
import {
  changePasswordSchema,
  type ChangePasswordValues,
} from '../model/schema'
import { useChangePassword } from '../model/use-change-password'

type FormError = { message: string; forgotLink?: boolean }

/** Khối "Đổi mật khẩu" của trang Cài đặt › Bảo mật. */
export function ChangePasswordCard() {
  const { refetch } = useSession()
  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { currentPassword: '', newPassword: '' },
  })
  const changePassword = useChangePassword()
  // Khóa nút từ lúc bấm (kể cả lúc đang kiểm tra dữ liệu) tới khi API trả về: tránh gửi 2 lần
  const busy = isSubmitting || changePassword.isPending
  const [formError, setFormError] = useState<FormError | null>(null)
  const [done, setDone] = useState(false)
  const newPassword = useWatch({ control, name: 'newPassword' })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    setDone(false)
    try {
      await changePassword.mutateAsync(values)
    } catch (err) {
      const error = toChangePasswordError(err)
      if (error.kind === 'current')
        setError(
          'currentPassword',
          { type: 'server', message: error.message },
          { shouldFocus: true },
        )
      else if (error.kind === 'new')
        setError(
          'newPassword',
          { type: 'server', message: error.message },
          { shouldFocus: true },
        )
      // Phiên đã hết: làm mới session, RequireAuth đưa về /login kèm redirectTo
      else if (error.kind === 'session') refetch().catch(() => {})
      else setFormError(error)
      return
    }
    reset()
    setDone(true)
    // Server đã cấp cookie phiên mới (các phiên khác bị thu hồi): đồng bộ lại session phía client
    refetch().catch(() => {})
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Đổi mật khẩu</CardTitle>
        <CardDescription>
          Sau khi đổi, các thiết bị khác sẽ bị đăng xuất.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={onSubmit}
          // Gõ lại sau khi đổi xong thì ẩn thông báo thành công
          onChange={() => setDone(false)}
          noValidate
          className="flex flex-col gap-4"
        >
          {/* Vùng live có sẵn từ đầu: trình đọc màn hình đọc được câu báo khi nó xuất hiện */}
          <div aria-live="polite" className="empty:-mt-4">
            {done && (
              <FormAlert variant="success">
                Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.
              </FormAlert>
            )}
          </div>
          {formError && (
            <FormAlert
              action={
                formError.forgotLink && (
                  <Button asChild variant="link" className="h-auto p-0">
                    <Link to={ROUTES.forgotPassword}>Quên mật khẩu?</Link>
                  </Button>
                )
              }
            >
              {formError.message}
            </FormAlert>
          )}
          <FormField
            id="currentPassword"
            label="Mật khẩu hiện tại"
            error={errors.currentPassword?.message}
          >
            {/*
              Không cho tự điền: máy đang đăng nhập sẵn (máy dùng chung) mà trình duyệt điền mật khẩu đã lưu thì
              người khác chỉ cần gõ mật khẩu mới là chiếm được tài khoản. `autocomplete="off"` + thuộc tính bỏ qua
              của 1Password/LastPass/Bitwarden; không có ô username ẩn để trình duyệt không coi đây là form đăng nhập.
            */}
            <PasswordInput
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              data-bwignore
              {...register('currentPassword')}
            />
          </FormField>
          <NewPasswordField
            label="Mật khẩu mới"
            registration={register('newPassword')}
            error={errors.newPassword?.message}
            password={newPassword}
          />
          <Button type="submit" disabled={busy} className="self-start">
            {busy ? 'Đang đổi mật khẩu…' : 'Đổi mật khẩu'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
