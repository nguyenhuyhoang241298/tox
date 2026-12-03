import { ChangePasswordCard } from '@/features/change-password'
import { SessionsCard } from '@/features/sessions'

/**
 * Cài đặt › Bảo mật. Mỗi khối là một card của feature riêng; khối mới (phiên đăng nhập, liên kết Google, passkey)
 * thêm vào danh sách bên dưới.
 */
export function SecuritySettingsPage() {
  return (
    <section aria-labelledby="security-heading" className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 id="security-heading" className="text-h2">
          Bảo mật
        </h2>
        <p className="text-body text-muted-foreground">
          Mật khẩu và cách đăng nhập.
        </p>
      </header>
      <div className="flex flex-col gap-6">
        <ChangePasswordCard />
        <SessionsCard />
      </div>
    </section>
  )
}
