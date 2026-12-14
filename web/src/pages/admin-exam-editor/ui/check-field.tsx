import { CircleAlert } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib'

/** Một ô đánh dấu có nhãn, vùng bấm ≥44px và lỗi có biểu tượng (DESIGN.md › Forms). */
export function CheckField({
  id,
  label,
  description,
  error,
  className,
  ...input
}: Omit<ComponentProps<'input'>, 'type'> & {
  id: string
  label: string
  description?: string
  error?: string
}) {
  const describedBy =
    [description && `${id}-description`, error && `${id}-error`]
      .filter(Boolean)
      .join(' ') || undefined
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label
        htmlFor={id}
        className="text-body flex min-h-11 cursor-pointer items-center gap-3"
      >
        <input
          id={id}
          type="checkbox"
          className="accent-primary size-5 shrink-0"
          aria-invalid={!!error}
          aria-describedby={describedBy}
          {...input}
        />
        {label}
      </label>
      {description && (
        <p
          id={`${id}-description`}
          className="text-caption text-muted-foreground"
        >
          {description}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-label text-danger flex items-start gap-1.5"
        >
          <CircleAlert
            aria-hidden
            strokeWidth={1.75}
            className="mt-px size-4 shrink-0"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
