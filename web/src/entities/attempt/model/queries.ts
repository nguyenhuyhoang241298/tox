import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ApiError, retryTransient } from '@/shared/api'
import { attemptApi, catalogApi } from '../api/attempt-api'
import type { AttemptSummary, CatalogExam, ExamMode } from './types'

export const catalogKeys = {
  all: ['catalog'] as const,
  list: () => [...catalogKeys.all, 'list'] as const,
  detail: (examId: string) => [...catalogKeys.all, 'detail', examId] as const,
}

export function useCatalogQuery() {
  return useQuery<CatalogExam[], ApiError>({
    queryKey: catalogKeys.list(),
    queryFn: catalogApi.list,
    retry: retryTransient,
  })
}

export function useCatalogExamQuery(examId: string) {
  return useQuery<CatalogExam, ApiError>({
    queryKey: catalogKeys.detail(examId),
    queryFn: () => catalogApi.get(examId),
    retry: retryTransient,
  })
}

/** Bắt đầu (hoặc làm tiếp) một lượt; xong thì kho đề tải lại để thẻ đề hiện "Làm tiếp". */
export function useStartAttempt() {
  const queryClient = useQueryClient()
  return useMutation<
    AttemptSummary,
    ApiError,
    { examId: string; mode: ExamMode }
  >({
    mutationFn: ({ examId, mode }) => attemptApi.start(examId, mode),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
  })
}
