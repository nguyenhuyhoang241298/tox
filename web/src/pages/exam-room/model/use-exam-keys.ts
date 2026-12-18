import { useEffect, useLayoutEffect, useRef } from 'react'
import type { OptionLetter } from '@/entities/attempt'

const BY_KEY: Record<string, number> = {
  '1': 0,
  '2': 1,
  '3': 2,
  '4': 3,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

/**
 * Bàn phím trong phòng thi (DESIGN.md): 1–4 hoặc A–D chọn đáp án câu đang xem, ←/→ chuyển câu. Bỏ qua khi đang gõ
 * trong ô nhập, khi giữ Ctrl / Alt / ⌘, và khi `enabled` tắt (hộp thoại đang mở).
 */
export function useExamKeys({
  enabled,
  letters,
  onChoose,
  onPrev,
  onNext,
}: {
  enabled: boolean
  letters: readonly OptionLetter[]
  onChoose: (letter: OptionLetter) => void
  onPrev: () => void
  onNext: () => void
}) {
  const handlers = useRef({ letters, onChoose, onPrev, onNext })
  useLayoutEffect(() => {
    handlers.current = { letters, onChoose, onPrev, onNext }
  })

  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return
      if (event.altKey || isTyping(event.target)) return
      const h = handlers.current
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        h.onPrev()
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        h.onNext()
        return
      }
      const index = BY_KEY[event.key.toLowerCase()]
      const letter = index === undefined ? undefined : h.letters[index]
      if (letter) {
        event.preventDefault()
        h.onChoose(letter)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}
