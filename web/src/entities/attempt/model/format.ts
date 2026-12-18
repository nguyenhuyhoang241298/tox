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
