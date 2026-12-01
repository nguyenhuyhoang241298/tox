import { CircleAlert } from 'lucide-react'

export function FormAlert({ children }: { children: string }) {
  return (
    <p
      role="alert"
      className="bg-danger-soft text-danger text-label flex items-start gap-2 rounded-md p-3"
    >
      <CircleAlert
        aria-hidden
        strokeWidth={1.75}
        className="mt-px size-4 shrink-0"
      />
      <span>{children}</span>
    </p>
  )
}
