import * as React from 'react'
import { cn } from '@/shared/lib'

/** Label — DESIGN.md › Type scale: `text-label` (14/1.4/500) in `foreground`. */
function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    <label
      data-slot="label"
      className={cn('text-label text-foreground', className)}
      {...props}
    />
  )
}

export { Label }
