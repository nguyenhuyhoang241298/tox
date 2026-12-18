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

export type OptionLetter = 'A' | 'B' | 'C' | 'D'

export interface StudentPassage {
  kind: string
  title?: string
  text: string
}

/** Nội dung nhóm câu học viên được thấy (không có đáp án, giải thích, kịch bản). */
export interface StudentContent {
  image?: { url: string; altText: string }
  graphic?: { type: string; title?: string; text: string }
  passage?: StudentPassage
  passages?: StudentPassage[]
}

export interface StudentQuestion {
  id: string
  number: number
  stem: string
  letters: OptionLetter[]
  /** null ở Part 1–2: lựa chọn chỉ đọc trong audio. */
  options: Partial<Record<OptionLetter, string>> | null
}

export interface StudentGroup {
  id: string
  part: number
  setType: string
  content: StudentContent
  questions: StudentQuestion[]
}

export interface StudentExam {
  title: string
  mode: ExamMode
  questionCount: number
  groups: StudentGroup[]
}

/** Đáp án một câu, giá trị tuyệt đối (server ghi đè, gửi lại không sao). */
export interface AnswerInput {
  questionId: string
  choice: OptionLetter | null
  isMarked: boolean
  timeSpentMs: number
  changeCount: number
}

export interface AttemptDetail extends AttemptSummary {
  serverNow: string
  exam: StudentExam
  answers: AnswerInput[]
}

export interface SaveAnswersResult {
  saved: number
  serverNow: string
}
