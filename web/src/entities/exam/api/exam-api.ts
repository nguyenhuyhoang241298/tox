import { apiRequest } from '@/shared/api'
import type { ExamDetail, ExamInput, ExamSummary } from '../model/types'

const BASE = '/admin/exams'

export const examApi = {
  list: () => apiRequest<ExamSummary[]>('GET', BASE),
  create: (input: ExamInput) => apiRequest<ExamDetail>('POST', BASE, input),
  get: (id: string) => apiRequest<ExamDetail>('GET', `${BASE}/${id}`),
}
