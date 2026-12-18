import { apiRequest } from '@/shared/api'
import type {
  AnswerInput,
  AttemptDetail,
  AttemptHistoryItem,
  AttemptResult,
  AttemptReview,
  AttemptSummary,
  CatalogExam,
  ExamMode,
  SaveAnswersResult,
} from '../model/types'

export const catalogApi = {
  list: () => apiRequest<CatalogExam[]>('GET', '/exams'),
  get: (examId: string) =>
    apiRequest<CatalogExam>('GET', `/exams/${encodeURIComponent(examId)}`),
}

const attempt = (id: string) => `/attempts/${encodeURIComponent(id)}`

export const attemptApi = {
  /** Bắt đầu lượt mới, hoặc trả lượt đang làm dở của đề này (server không tạo lượt thứ hai). */
  start: (examId: string, mode: ExamMode) =>
    apiRequest<AttemptSummary>('POST', '/attempts', { examId, mode }),
  get: (id: string) => apiRequest<AttemptDetail>('GET', attempt(id)),
  /** `keepalive`: dùng khi trang đang đóng, request vẫn đi hết. */
  saveAnswers: (id: string, answers: AnswerInput[], keepalive = false) =>
    apiRequest<SaveAnswersResult>(
      'PATCH',
      `${attempt(id)}/answers`,
      { answers },
      { keepalive },
    ),
  submit: (id: string) => apiRequest<unknown>('POST', `${attempt(id)}/submit`),
  /** 409 khi lượt chưa nộp. */
  result: (id: string) =>
    apiRequest<AttemptResult>('GET', `${attempt(id)}/result`),
  /** 409 khi lượt chưa nộp: chưa nộp thì không xem được đáp án. */
  review: (id: string) =>
    apiRequest<AttemptReview>('GET', `${attempt(id)}/review`),
  history: () => apiRequest<AttemptHistoryItem[]>('GET', '/attempts'),
}
