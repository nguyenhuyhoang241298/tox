import { Eye, EyeOff } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/shared/lib'
import { Input } from './input'

/**
 * PasswordInput — Input with a show/hide toggle inside its right edge (44x44 target).
 * `ref` is a normal prop in React 19 and lands on the inner input.
 */
function PasswordInput({
  className,
  disabled,
  ...props
}: Omit<React.ComponentProps<'input'>, 'type'>) {
  const [visible, setVisible] = React.useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div data-slot="password-input" className="relative w-full">
      <Input
        {...props}
        disabled={disabled}
        type={visible ? 'text' : 'password'}
        className={cn('pr-11', className)}
      />
      <button
        type="button"
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        disabled={disabled}
        onClick={() => setVisible((v) => !v)}
        className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Icon aria-hidden strokeWidth={1.75} className="size-5" />
      </button>
    </div>
  )
}

export { PasswordInput }
