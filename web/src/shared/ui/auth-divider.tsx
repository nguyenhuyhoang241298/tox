/** Đường kẻ "hoặc" giữa đăng nhập bằng Google và form email/mật khẩu. */
export function AuthDivider() {
  return (
    <div className="text-label text-muted-foreground flex items-center gap-3">
      <span aria-hidden className="bg-border h-px flex-1" />
      <span>hoặc</span>
      <span aria-hidden className="bg-border h-px flex-1" />
    </div>
  )
}
