import { apiRequest } from '@/shared/api'
import type { AttemptSummary, CatalogExam, ExamMode } from '../model/types'

export const catalogApi = {
  list: () => apiRequest<CatalogExam[]>('GET', '/exams'),
  get: (examId: string) =>
    apiRequest<CatalogExam>('GET', `/exams/${encodeURIComponent(examId)}`),
}

export const attemptApi = {
  /** Bắt đầu lượt mới, hoặc trả lượt đang làm dở của đề này (server không tạo lượt thứ hai). */
  start: (examId: string, mode: ExamMode) =>
    apiRequest<AttemptSummary>('POST', '/attempts', { examId, mode }),
}
