import { useMutationState, type MutationKey } from '@tanstack/react-query'

/**
 * Biến (vd. id dòng) của các mutation cùng `mutationKey` đang chạy, để mỗi dòng của danh sách khóa nút riêng.
 * Hai dòng có thể chạy song song; `isPending` của một `useMutation` chỉ nhớ lần gọi cuối.
 */
export function usePendingVariables<T>(mutationKey: MutationKey): T[] {
  return useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: (mutation) => mutation.state.variables as T,
  })
}
