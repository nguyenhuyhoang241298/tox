/** Giờ còn lại dạng phút:giây, phút không giới hạn ("75:00", "120:00", "0:07"), làm tròn lên từng giây. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
