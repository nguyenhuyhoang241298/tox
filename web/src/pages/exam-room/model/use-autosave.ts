import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { attemptApi, type AnswerInput } from '@/entities/attempt'
import { ApiError } from '@/shared/api'
import {
  type AnswerSheet,
  pendingAnswers,
  sameAnswer,
  type SheetAction,
} from './answer-sheet'
import { writeLocalSheet } from './local-sheet'

/** Gom thay đổi rồi gửi sau 1,5 giây; thêm một lần mỗi 30 giây nếu còn câu chưa gửi. */
export const SAVE_DEBOUNCE_MS = 1500
export const SAVE_INTERVAL_MS = 30_000

/**
 * saved: server đã có hết; saving: đang gửi hoặc đợi gom; offline: mất mạng, đáp án vẫn trên máy; error: server từ
 * chối vì lý do khác (sẽ thử lại); closed: lượt đã nộp hoặc hết giờ, không nhận đáp án nữa.
 */
export type SaveStatus = 'saved' | 'saving' | 'offline' | 'error' | 'closed'

export type FlushResult = 'saved' | 'offline' | 'error' | 'closed'

const isOffline = () =>
  typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Tự lưu phiếu trả lời: mỗi thay đổi ghi ngay `localStorage`, rồi gửi server theo lịch ở trên, khi có mạng lại và khi
 * rời trang (`keepalive`). `flush()` gửi ngay các câu đang chờ (dùng trước khi nộp).
 */
export function useAutosave({
  attemptId,
  sheet,
  dispatch,
  onServerNow,
}: {
  attemptId: string
  sheet: AnswerSheet
  dispatch: (action: SheetAction) => void
  onServerNow?: (serverNow: string) => void
}) {
  const [status, setStatus] = useState<SaveStatus>(() =>
    sheet.pending.length > 0 ? (isOffline() ? 'offline' : 'saving') : 'saved',
  )
  const latest = useRef(sheet)
  const onServerNowRef = useRef(onServerNow)
  useLayoutEffect(() => {
    latest.current = sheet
    onServerNowRef.current = onServerNow
  })
  const inFlight = useRef<Promise<FlushResult> | null>(null)
  const closed = useRef(false)

  const send = useCallback(
    async (answers: AnswerInput[]): Promise<FlushResult> => {
      try {
        const result = await attemptApi.saveAnswers(attemptId, answers)
        dispatch({ type: 'sent', answers })
        onServerNowRef.current?.(result.serverNow)
        return 'saved'
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          closed.current = true
          return 'closed'
        }
        if (isOffline() || (error instanceof ApiError && error.status === 0))
          return 'offline'
        return 'error'
      }
    },
    [attemptId, dispatch],
  )

  const flush = useCallback(async (): Promise<FlushResult> => {
    let justSent: AnswerInput[] = []
    for (;;) {
      if (closed.current) return 'closed'
      // Đang gửi: chờ lượt đó xong rồi gửi tiếp phần đổi thêm trong lúc chờ
      while (inFlight.current) await inFlight.current
      // Bỏ qua câu vừa gửi mà trang chưa kịp vẽ lại (phiếu trong ref còn cũ)
      const answers = pendingAnswers(latest.current).filter(
        (a) =>
          !justSent.some(
            (s) => s.questionId === a.questionId && sameAnswer(s, a),
          ),
      )
      if (answers.length === 0) {
        setStatus('saved')
        return 'saved'
      }
      setStatus('saving')
      const run = send(answers)
      inFlight.current = run
      const result = await run.finally(() => {
        inFlight.current = null
      })
      setStatus(result)
      if (result !== 'saved') return result
      justSent = [...justSent, ...answers]
    }
  }, [send])

  // Ghi máy ngay mỗi lần đổi; gom gửi server sau 1,5 giây
  useEffect(() => {
    if (closed.current) return
    writeLocalSheet(attemptId, sheet)
    if (sheet.pending.length === 0) return
    setStatus((s) => (s === 'offline' ? s : 'saving'))
    const id = setTimeout(() => void flush(), SAVE_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [attemptId, sheet, flush])

  // Lưới an toàn: mỗi 30 giây, và ngay khi có mạng lại
  useEffect(() => {
    const retry = () => {
      if (pendingAnswers(latest.current).length > 0) void flush()
    }
    const id = setInterval(retry, SAVE_INTERVAL_MS)
    const goOffline = () => {
      if (pendingAnswers(latest.current).length > 0) setStatus('offline')
    }
    window.addEventListener('online', retry)
    window.addEventListener('offline', goOffline)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', retry)
      window.removeEventListener('offline', goOffline)
    }
  }, [flush])

  // Rời trang (đóng tab, chuyển app trên điện thoại): gửi nốt bằng keepalive, không chờ kết quả
  useEffect(() => {
    const leave = () => {
      const answers = pendingAnswers(latest.current)
      if (answers.length === 0 || closed.current) return
      void attemptApi.saveAnswers(attemptId, answers, true).catch(() => {
        // Bản trên máy vẫn còn, lần mở sau sẽ gửi lại
      })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') leave()
    }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [attemptId])

  // Đã nộp xong: thôi ghi máy và thôi gửi, để bản trên máy xoá đi không bị ghi lại
  const close = useCallback(() => {
    closed.current = true
  }, [])

  return { status, flush, close }
}
