import { apiRequest } from '@/shared/api'
import type {
  AudioScript,
  ExamDetail,
  ExamInput,
  ExamStatus,
  ExamSummary,
  GroupInput,
  ValidationReport,
} from '../model/types'

const BASE = '/admin/exams'
const exam = (id: string) => `${BASE}/${id}`
const group = (id: string, groupId: string) => `${exam(id)}/groups/${groupId}`

export const examApi = {
  list: () => apiRequest<ExamSummary[]>('GET', BASE),
  create: (input: ExamInput) => apiRequest<ExamDetail>('POST', BASE, input),
  get: (id: string) => apiRequest<ExamDetail>('GET', exam(id)),
  update: (id: string, input: Partial<ExamInput>) =>
    apiRequest<ExamDetail>('PATCH', exam(id), input),
  remove: (id: string) => apiRequest<null>('DELETE', exam(id)),
  addGroup: (id: string, input: GroupInput) =>
    apiRequest<ExamDetail>('POST', `${exam(id)}/groups`, input),
  replaceGroup: (id: string, groupId: string, input: GroupInput) =>
    apiRequest<ExamDetail>('PUT', group(id, groupId), input),
  removeGroup: (id: string, groupId: string) =>
    apiRequest<ExamDetail>('DELETE', group(id, groupId)),
  moveGroup: (id: string, groupId: string, direction: 'up' | 'down') =>
    apiRequest<ExamDetail>('POST', `${group(id, groupId)}/move`, { direction }),
  validation: (id: string) =>
    apiRequest<ValidationReport>('GET', `${exam(id)}/validation`),
  audioScript: (id: string) =>
    apiRequest<AudioScript>('GET', `${exam(id)}/audio-script`),
  setStatus: (id: string, status: ExamStatus) =>
    apiRequest<ExamDetail>('POST', `${exam(id)}/status`, { status }),
}
