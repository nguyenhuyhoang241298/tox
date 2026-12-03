const SNOOZE_MS = 30 * 86_400_000

const keyOf = (userId: string) => `tox:passkey-nudge:${userId}`

/** User đã chọn "Để sau" trong 30 ngày qua? Lỗi storage hoặc giá trị hỏng thì coi như chưa chọn. */
export function isNudgeSnoozed(userId: string, now: Date): boolean {
  try {
    const stored = localStorage.getItem(keyOf(userId))
    if (stored === null) return false
    const at = new Date(stored).getTime()
    if (Number.isNaN(at)) return false
    return now.getTime() - at < SNOOZE_MS
  } catch {
    return false
  }
}

/** Lưu thời điểm chọn "Để sau"; không ném lỗi khi storage bị chặn. */
export function snoozeNudge(userId: string, now: Date): void {
  try {
    localStorage.setItem(keyOf(userId), now.toISOString())
  } catch {
    // Bỏ qua: lời mời vẫn ẩn trong phiên này nhờ state của component
  }
}
