import type { UseFormRegisterReturn } from 'react-hook-form'
import { FormField } from './form-field'
import { PasswordInput } from './password-input'
import { PasswordStrengthMeter } from './password-strength-meter'

interface NewPasswordFieldProps {
  label: string
  /** Kết quả `register('…')` của react-hook-form; tên trường cũng là `id` của ô nhập. */
  registration: UseFormRegisterReturn
  error?: string
  /** Giá trị hiện tại (từ `useWatch`) để đo độ mạnh. */
  password: string
}

/** Ô đặt mật khẩu mới: gợi ý độ dài, ô nhập ẩn/hiện (autoComplete new-password) và thanh đo độ mạnh. */
export function NewPasswordField({
  label,
  registration,
  error,
  password,
}: NewPasswordFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <FormField
        id={registration.name}
        label={label}
        description="Ít nhất 12 ký tự. Nên dùng cụm từ dễ nhớ."
        error={error}
      >
        <PasswordInput autoComplete="new-password" {...registration} />
      </FormField>
      <PasswordStrengthMeter password={password} />
    </div>
  )
}
