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

/** Số câu đúng / sai / bỏ trống trên tổng số câu. */
export interface Tally {
  correct: number
  wrong: number
  blank: number
  total: number
}

export type SubmitReason = 'user' | 'timeout'

/** Kết quả lượt đã nộp (`GET /attempts/:id/result`). Điểm là điểm quy đổi ước tính, không phải điểm ETS. */
export interface AttemptResult extends AttemptSummary {
  submitReason: SubmitReason | null
  durationMs: number
  scoreIsEstimate: true
  scoreTableVersion: number | null
  listeningCorrect: number | null
  readingCorrect: number | null
  listeningScore: number | null
  readingScore: number | null
  /** null ở chế độ Reading. */
  totalScore: number | null
  overall: Tally
  byPart: (Tally & { part: number })[]
  bySkillTag: (Tally & { skillTag: string })[]
}

export interface ReviewQuestion {
  questionId: string
  number: number
  part: number
  choice: OptionLetter | null
  answer: OptionLetter
  correct: boolean
  explanationVi: string | null
  evidence: string[]
}

/** Xem lại lượt đã nộp (`GET /attempts/:id/review`): đề, đáp án đúng, giải thích. */
export interface AttemptReview extends AttemptSummary {
  exam: StudentExam
  questions: ReviewQuestion[]
}

/** Một lượt trong lịch sử (`GET /attempts`), mới nhất trước. */
export interface AttemptHistoryItem extends AttemptSummary {
  submitReason: SubmitReason | null
  readingCorrect: number | null
  readingScore: number | null
  listeningScore: number | null
  totalScore: number | null
}
