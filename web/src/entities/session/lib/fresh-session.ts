/** Phiên "fresh": tạo chưa tới 10 phút (600 s), trùng ngưỡng `assertFreshSession` của backend. */
export const FRESH_SESSION_MS = 600_000

export function isSessionFresh(createdAt: Date | null, now: Date): boolean {
  return (
    createdAt !== null && now.getTime() - createdAt.getTime() < FRESH_SESSION_MS
  )
}
