import { ChangePasswordCard } from '@/features/change-password'
import { LinkedAccountsCard } from '@/features/linked-accounts'
import { PasskeysCard } from '@/features/passkeys'
import { SessionsCard } from '@/features/sessions'

/**
 * Cài đặt › Bảo mật. Mỗi khối là một card của feature riêng (đổi mật khẩu, phiên đăng nhập, tài khoản liên kết,
 * passkey); khối mới thêm vào danh sách bên dưới.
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
        <LinkedAccountsCard />
        <PasskeysCard />
      </div>
    </section>
  )
}
