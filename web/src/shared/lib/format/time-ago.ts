const relativeTime = new Intl.RelativeTimeFormat('vi', { numeric: 'always' })

/** "vừa xong" / "5 phút trước" / "3 giờ trước" / "2 ngày trước", để ghép vào câu ("Hoạt động …", "Dùng lần cuối …"). */
export function formatTimeAgo(date: Date, now = Date.now()): string {
  const minutes = Math.floor((now - date.getTime()) / 60_000)
  if (minutes < 1) return 'vừa xong'
  if (minutes < 60) return relativeTime.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return relativeTime.format(-hours, 'hour')
  return relativeTime.format(-Math.floor(hours / 24), 'day')
}
