import { EXAM_MODE_LABELS, type CatalogMode, type ExamProgress } from './types'

/** "Reading · 100 câu · 75 phút". */
export function describeMode(mode: CatalogMode): string {
  return `${EXAM_MODE_LABELS[mode.mode]} · ${mode.questionCount} câu · ${mode.durationMinutes} phút`
}

/** Điểm của lượt nộp gần nhất: tổng điểm khi có (full test), không thì điểm Reading. */
export function lastScore(progress: ExamProgress): number | null {
  const last = progress.lastSubmitted
  if (!last) return null
  return last.totalScore ?? last.readingScore
}

/** Thời gian làm bài: "52 phút 10 giây", "45 giây", "1 giờ 5 phút". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0)
    return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`
  if (minutes > 0)
    return seconds > 0 ? `${minutes} phút ${seconds} giây` : `${minutes} phút`
  return `${seconds} giây`
}

const DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Ngày giờ theo giờ máy người xem: "19:05 18/12/2026". */
export function formatDateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso))
}

/** Điểm chính của lượt: tổng điểm khi có (full test), không thì điểm Reading. */
export function mainScore(item: {
  totalScore: number | null
  readingScore: number | null
}): number | null {
  return item.totalScore ?? item.readingScore
}
