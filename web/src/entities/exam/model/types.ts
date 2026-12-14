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

export type OptionLetter = 'A' | 'B' | 'C' | 'D'
export const OPTION_LETTERS = [
  'A',
  'B',
  'C',
  'D',
] as const satisfies readonly OptionLetter[]

export type ValidationIssue = {
  severity: 'error' | 'warning'
  /** Mã ổn định, xem `backend/src/api/exams/validation`. */
  code: string
  message: string
  part?: number
  groupId?: string
  questionNumber?: number
}

export type ValidationReport = {
  issues: ValidationIssue[]
  errorCount: number
  warningCount: number
}

export type AudioSilenceReason =
  'after_question' | 'graphic_question' | 'between_turns' | 'next_page'

/** Một đoạn trong kịch bản audio phần nghe (GET /:id/audio-script). */
export type AudioSegment =
  | {
      kind: 'speech'
      part: number
      questionNumber: number | null
      /** Vai trong kịch bản ("narrator" là người dẫn). */
      role: string
      /** Mã giọng: "N" là người dẫn, "W-Br", "W-Br-2"… */
      voice: string
      text: string
      durationMs: number
    }
  | {
      kind: 'silence'
      part: number
      questionNumber: number | null
      reason: AudioSilenceReason
      durationMs: number
    }

export type AudioVoiceUsage = {
  code: string
  provider: string
  name: string
  locale: string
  segments: number
  durationMs: number
}

export type AudioScript = {
  segments: AudioSegment[]
  totalMs: number
  /** Khoảng mục tiêu khi đủ 100 câu nghe (ms). */
  targetMs: [number, number]
  listeningQuestions: number
  voices: AudioVoiceUsage[]
}

export type QuestionInput = {
  stem: string
  options: Partial<Record<OptionLetter, string>>
  answer: OptionLetter
  difficulty: 'easy' | 'medium' | 'hard' | null
  skillTag: string | null
  explanationVi: string | null
  extras: Record<string, unknown> | null
}

/** Body thêm/sửa nhóm câu (`POST /:id/groups`, `PUT /:id/groups/:groupId`). */
export type GroupInput = {
  part: number
  setType: string
  content: Record<string, unknown>
  questions: QuestionInput[]
}
