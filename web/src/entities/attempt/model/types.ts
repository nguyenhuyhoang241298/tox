/** Chế độ làm bài. Hiện server chỉ mở `reading` (Part 5–7); `full` có khi đề có audio. */
export type ExamMode = 'reading' | 'full'

export const EXAM_MODE_LABELS: Record<ExamMode, string> = {
  reading: 'Reading',
  full: 'Full test',
}

export interface CatalogMode {
  mode: ExamMode
  questionCount: number
  durationMinutes: number
  parts: { part: number; questionCount: number }[]
}

export interface ExamProgress {
  inProgress: { id: string; deadlineAt: string } | null
  lastSubmitted: {
    id: string
    submittedAt: string
    readingScore: number | null
    totalScore: number | null
  } | null
}

/** Một đề trong kho đề (`GET /exams`): bản xuất bản mới nhất kèm tiến độ của người đang xem. */
export interface CatalogExam {
  id: string
  title: string
  description: string | null
  modes: CatalogMode[]
  progress: ExamProgress
}

export interface AttemptSummary {
  id: string
  examId: string | null
  title: string
  mode: ExamMode
  status: 'in_progress' | 'submitted'
  startedAt: string
  deadlineAt: string
  submittedAt: string | null
}
