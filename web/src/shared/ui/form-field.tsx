import { CircleAlert } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/shared/lib'
import { Label } from './label'

interface FormFieldProps {
  id: string
  label: string
  description?: string
  error?: string
  className?: string
  /** Một ô nhập (`Input`, `Textarea`, …): nhận `id`, `aria-invalid`, `aria-describedby`. */
  children: React.ReactElement<{
    id?: string
    'aria-invalid'?: React.AriaAttributes['aria-invalid']
    'aria-describedby'?: string
  }>
}

/**
 * FormField — label + control + description + error (DESIGN.md › Components, Input).
 * Clones the single child with `id`, `aria-invalid` and a merged `aria-describedby`.
 * Errors carry an icon and `role="alert"` so they never rely on color alone.
 */
function FormField({
  id,
  label,
  description,
  error,
  className,
  children,
}: FormFieldProps) {
  const descriptionId = `${id}-description`
  const errorId = `${id}-error`
  const describedBy =
    [
      children.props['aria-describedby'],
      description ? descriptionId : undefined,
      error ? errorId : undefined,
    ]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div
      data-slot="form-field"
      className={cn('flex flex-col gap-1.5', className)}
    >
      <Label htmlFor={id}>{label}</Label>
      {React.cloneElement(children, {
        id,
        'aria-invalid': !!error,
        'aria-describedby': describedBy,
      })}
      {description && (
        <p id={descriptionId} className="text-caption text-muted-foreground">
          {description}
        </p>
      )}
      {error && (
        <p
          id={errorId}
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

export { FormField, type FormFieldProps }
