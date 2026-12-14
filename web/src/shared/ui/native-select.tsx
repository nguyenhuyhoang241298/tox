import { ChevronDown } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/shared/lib'

/** NativeSelect — `<select>` của trình duyệt, cùng kích thước và viền với `Input` (h-11, radius md). */
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <div className={cn('relative w-full', className)}>
      <select
        data-slot="native-select"
        className={cn(
          'border-input bg-card text-body h-11 w-full min-w-0 appearance-none rounded-md border pr-10 pl-3 transition-[border-color] disabled:cursor-not-allowed disabled:opacity-40',
          'focus-visible:border-ring',
          'aria-invalid:border-danger',
        )}
        {...props}
      />
      <ChevronDown
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2"
        strokeWidth={1.75}
        aria-hidden
      />
    </div>
  )
}

export { NativeSelect }
