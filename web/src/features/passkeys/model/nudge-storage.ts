import { readStorage, writeStorage } from '@/shared/lib'

const SNOOZE_MS = 30 * 86_400_000

const keyOf = (userId: string) => `tox:passkey-nudge:${userId}`

/** User đã chọn "Để sau" trong 30 ngày qua? Lỗi storage hoặc giá trị hỏng thì coi như chưa chọn. */
export function isNudgeSnoozed(userId: string, now: Date): boolean {
  const stored = readStorage(keyOf(userId))
  if (stored === null) return false
  const at = new Date(stored).getTime()
  if (Number.isNaN(at)) return false
  return now.getTime() - at < SNOOZE_MS
}

/** Lưu thời điểm chọn "Để sau"; không ném lỗi khi storage bị chặn (lời mời vẫn ẩn nhờ state của component). */
export function snoozeNudge(userId: string, now: Date): void {
  writeStorage(keyOf(userId), now.toISOString())
}
