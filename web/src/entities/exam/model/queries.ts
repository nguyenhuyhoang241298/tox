import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ApiError, retryTransient } from '@/shared/api'
import { examApi } from '../api/exam-api'
import type { ExamDetail, ExamInput, ExamSummary } from './types'

export const examKeys = {
  all: ['admin', 'exams'] as const,
  list: () => [...examKeys.all, 'list'] as const,
  detail: (id: string) => [...examKeys.all, 'detail', id] as const,
}

export function useExamsQuery() {
  return useQuery<ExamSummary[], ApiError>({
    queryKey: examKeys.list(),
    queryFn: examApi.list,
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
