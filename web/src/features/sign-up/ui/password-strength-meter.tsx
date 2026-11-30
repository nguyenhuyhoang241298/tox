import { useEffect, useState } from 'react'
import { cn } from '@/shared/lib'
import { estimatePasswordStrength } from '../lib/password-strength'

type Result = Awaited<ReturnType<typeof estimatePasswordStrength>>

const SEGMENT_COLOR = [
  'bg-danger',
  'bg-danger',
  'bg-warning',
  'bg-primary',
  'bg-success',
] as const

/** 4 segments + a text label (never color alone). Advisory: does not block submit. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const [result, setResult] = useState<{ for: string; value: Result }>()

  useEffect(() => {
    if (!password) return
    let stale = false
    const timer = setTimeout(() => {
      void estimatePasswordStrength(password).then((value) => {
        if (!stale) setResult({ for: password, value })
      })
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [password])

  if (!password || result?.for !== password) return null
  const { score, label } = result.value
  const filled = Math.max(score, 1)

  return (
    <div
      data-slot="password-strength"
      className="flex items-center gap-3"
      aria-live="polite"
    >
      <div aria-hidden className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={cn(
              'h-2 flex-1 rounded-full',
              i <= filled ? SEGMENT_COLOR[score] : 'bg-muted',
            )}
          />
        ))}
      </div>
      <span className="text-label text-foreground">Độ mạnh: {label}</span>
    </div>
  )
}
