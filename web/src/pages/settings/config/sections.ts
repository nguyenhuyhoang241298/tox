import { type LucideIcon, ShieldCheck, Sparkles } from 'lucide-react'

export interface SettingsSection {
  /** Đoạn đường dẫn con dưới /settings, ví dụ 'security' → /settings/security. */
  path: string
  title: string
  description: string
  icon: LucideIcon
}

/**
 * Các mục của trang Cài đặt, theo thứ tự trên menu. `/settings` chuyển sang mục đầu tiên.
 * Thêm mục mới: thêm một phần tử ở đây, tạo trang của mục, và thêm route con trong src/app/router.tsx.
 */
export const SETTINGS_SECTIONS: readonly [
  SettingsSection,
  ...SettingsSection[],
] = [
  {
    path: 'security',
    title: 'Bảo mật',
    description: 'Mật khẩu và cách đăng nhập.',
    icon: ShieldCheck,
  },
  {
    path: 'ai',
    title: 'Trợ lý AI',
    description: 'Bong bóng chat với trợ lý học tiếng Anh.',
    icon: Sparkles,
  },
]
