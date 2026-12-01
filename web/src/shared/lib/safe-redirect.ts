/**
 * Chỉ nhận đường dẫn nội bộ (vd. "/history") làm đích chuyển hướng sau đăng nhập; còn lại về "/".
 * Phân giải bằng URL như trình duyệt (bỏ tab/xuống dòng, "\" thành "/") rồi so origin, nên các dạng
 * "//host", "/\host", "/\t/host" đều bị chặn (open redirect).
 */
export function safeRedirect(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/')) return '/'
  const { origin } = window.location
  const url = new URL(raw, origin)
  if (url.origin !== origin) return '/'
  return url.pathname + url.search + url.hash
}
