import * as React from 'react'
import { cn } from '@/shared/lib'

/** Textarea — cùng viền, nền, chữ với `Input`; cao theo số dòng, không cố định chiều cao (WCAG 1.4.12). */
function Textarea({
  className,
  rows = 3,
  ...props
}: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={rows}
      data-slot="textarea"
      className={cn(
        'border-input bg-card text-body placeholder:text-muted-foreground w-full min-w-0 rounded-md border px-3 py-2 transition-[border-color] disabled:cursor-not-allowed disabled:opacity-40',
        'focus-visible:border-ring',
        'aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
