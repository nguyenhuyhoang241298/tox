import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ApiError, retryTransient } from '@/shared/api'
import { examApi } from '../api/exam-api'
import type {
  AudioScript,
  ExamDetail,
  ExamInput,
  ExamSummary,
  ValidationReport,
} from './types'

export const examKeys = {
  all: ['admin', 'exams'] as const,
  list: () => [...examKeys.all, 'list'] as const,
  detail: (id: string) => [...examKeys.all, 'detail', id] as const,
  validation: (id: string) => [...examKeys.all, 'validation', id] as const,
  audioScript: (id: string) => [...examKeys.all, 'audio-script', id] as const,
}

export function useExamsQuery() {
  return useQuery<ExamSummary[], ApiError>({
    queryKey: examKeys.list(),
    queryFn: examApi.list,
    retry: retryTransient,
  })
}

export function useExamQuery(id: string) {
  return useQuery<ExamDetail, ApiError>({
    queryKey: examKeys.detail(id),
    queryFn: () => examApi.get(id),
    retry: retryTransient,
  })
}

export function useExamValidationQuery(id: string) {
  return useQuery<ValidationReport, ApiError>({
    queryKey: examKeys.validation(id),
    queryFn: () => examApi.validation(id),
    retry: retryTransient,
  })
}

export function useExamAudioScriptQuery(id: string) {
  return useQuery<AudioScript, ApiError>({
    queryKey: examKeys.audioScript(id),
    queryFn: () => examApi.audioScript(id),
    retry: retryTransient,
  })
}

/** Tạo đề nháp; xong thì tải lại danh sách và đặt sẵn chi tiết đề mới vào cache. */
export function useCreateExam() {
  const queryClient = useQueryClient()
  return useMutation<ExamDetail, ApiError, ExamInput>({
    mutationFn: examApi.create,
    onSuccess: (exam) => {
      queryClient.setQueryData(examKeys.detail(exam.id), exam)
      return queryClient.invalidateQueries({ queryKey: examKeys.list() })
    },
  })
}

/**
 * Một thao tác sửa đề (mọi API sửa đều trả đề đầy đủ): ghi kết quả vào cache chi tiết, làm mới báo cáo kiểm tra
 * và danh sách. Lỗi 409/404 (đề đã đổi trạng thái hoặc bị xóa ở nơi khác) thì tải lại đề.
 */
export function useExamMutation<TVariables>(
  id: string,
  mutationFn: (variables: TVariables) => Promise<ExamDetail>,
) {
  const queryClient = useQueryClient()
  const refreshOthers = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: examKeys.validation(id) }),
      queryClient.invalidateQueries({ queryKey: examKeys.audioScript(id) }),
      queryClient.invalidateQueries({ queryKey: examKeys.list() }),
    ])
  return useMutation<ExamDetail, ApiError, TVariables>({
    mutationFn,
    onSuccess: (exam) => {
      queryClient.setQueryData(examKeys.detail(id), exam)
      // Không chờ: nút hết "đang gửi" ngay khi có đề mới, báo cáo và danh sách tải lại sau
      void refreshOthers()
    },
    onError: (error) => {
      if (error.status === 409 || error.status === 404) {
        return Promise.all([
          queryClient.invalidateQueries({ queryKey: examKeys.detail(id) }),
          refreshOthers(),
        ])
      }
    },
  })
}

/** Xóa đề (chỉ admin): bỏ chi tiết khỏi cache, tải lại danh sách. */
export function useDeleteExam(id: string) {
  const queryClient = useQueryClient()
  return useMutation<null, ApiError, void>({
    mutationFn: () => examApi.remove(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: examKeys.detail(id) })
      queryClient.removeQueries({ queryKey: examKeys.validation(id) })
      queryClient.removeQueries({ queryKey: examKeys.audioScript(id) })
      return queryClient.invalidateQueries({ queryKey: examKeys.list() })
    },
  })
}
