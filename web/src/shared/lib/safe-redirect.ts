/**
 * Chỉ nhận đường dẫn nội bộ (vd. "/history") làm đích chuyển hướng sau đăng nhập; còn lại về "/".
 * "//host" và "/\host" bị trình duyệt hiểu là URL tới host khác (open redirect).
 */
export function safeRedirect(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/')) return '/'
  if (raw[1] === '/' || raw[1] === '\\') return '/'
  return raw
}
