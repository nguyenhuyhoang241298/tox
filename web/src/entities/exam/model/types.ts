/** Kiểu dữ liệu đề thi, khớp API `/api/v1/admin/exams` (backend `api/exams/examModel.ts`, `examService.ts`). */
export const EXAM_STATUSES = ['draft', 'review', 'published'] as const
export type ExamStatus = (typeof EXAM_STATUSES)[number]

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  draft: 'Nháp',
  review: 'Chờ duyệt',
  published: 'Đã xuất bản',
}

export type ExamSummary = {
  id: string
  title: string
  status: ExamStatus
  questionCount: number
  /** ISO 8601. */
  updatedAt: string
}

export type ExamQuestion = {
  id: string
  position: number
  /** Số câu 1–200 trong đề, do backend tính. */
  number: number | null
  stem: string
  options: Partial<Record<'A' | 'B' | 'C' | 'D', string>>
  answer: string
  difficulty: 'easy' | 'medium' | 'hard' | null
  skillTag: string | null
  explanationVi: string | null
  extras: Record<string, unknown> | null
}

export type ExamGroup = {
  id: string
  part: number
  setType: string
  position: number
  content: Record<string, unknown>
  questions: ExamQuestion[]
}

export type ExamDetail = {
  id: string
  title: string
  description: string | null
  status: ExamStatus
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  groups: ExamGroup[]
}

export type ExamInput = { title: string; description: string | null }

/** Tổng số câu của một đề hoàn chỉnh. */
export const EXAM_QUESTION_TOTAL = 200
