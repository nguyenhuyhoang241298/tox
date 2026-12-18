import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ApiError, retryTransient } from '@/shared/api'
import { attemptApi, catalogApi } from '../api/attempt-api'
import type {
  AttemptDetail,
  AttemptHistoryItem,
  AttemptResult,
  AttemptReview,
  AttemptSummary,
  CatalogExam,
  ExamMode,
} from './types'

export const catalogKeys = {
  all: ['catalog'] as const,
  list: () => [...catalogKeys.all, 'list'] as const,
  detail: (examId: string) => [...catalogKeys.all, 'detail', examId] as const,
}

export const attemptKeys = {
  all: ['attempts'] as const,
  detail: (id: string) => [...attemptKeys.all, 'detail', id] as const,
  result: (id: string) => [...attemptKeys.all, 'result', id] as const,
  review: (id: string) => [...attemptKeys.all, 'review', id] as const,
  history: () => [...attemptKeys.all, 'history'] as const,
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

/**
 * Lượt làm bài cho phòng thi. Tải một lần: trong phòng thi đáp án sống ở trạng thái của trang, tải lại ngầm sẽ ghi
 * đè lựa chọn chưa kịp gửi.
 */
export function useAttemptQuery(id: string) {
  return useQuery<AttemptDetail, ApiError>({
    queryKey: attemptKeys.detail(id),
    queryFn: () => attemptApi.get(id),
    retry: retryTransient,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** Nộp bài; xong thì kho đề (thẻ đề hết "Làm tiếp") và lịch sử tải lại. */
export function useSubmitAttempt() {
  const queryClient = useQueryClient()
  return useMutation<unknown, ApiError, string>({
    mutationFn: (id) => attemptApi.submit(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: catalogKeys.all }),
        queryClient.invalidateQueries({ queryKey: attemptKeys.history() }),
      ]),
  })
}

export function useAttemptResultQuery(id: string) {
  return useQuery<AttemptResult, ApiError>({
    queryKey: attemptKeys.result(id),
    queryFn: () => attemptApi.result(id),
    retry: retryTransient,
    // Lượt đã nộp không đổi nữa: không cần tải lại ngầm
    staleTime: Infinity,
  })
}

export function useAttemptReviewQuery(id: string) {
  return useQuery<AttemptReview, ApiError>({
    queryKey: attemptKeys.review(id),
    queryFn: () => attemptApi.review(id),
    retry: retryTransient,
    staleTime: Infinity,
  })
}

export function useAttemptHistoryQuery() {
  return useQuery<AttemptHistoryItem[], ApiError>({
    queryKey: attemptKeys.history(),
    queryFn: attemptApi.history,
    retry: retryTransient,
  })
}
