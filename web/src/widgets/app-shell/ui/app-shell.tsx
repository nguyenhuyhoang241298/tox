import { LogOut, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import {
  CONTENT_ROLES,
  hasRole,
  useSession,
  useSignOut,
} from '@/entities/session'
import { AiChatWidget } from '@/features/ai-chat'
import { PasskeyNudge } from '@/features/passkeys'
import { ROUTES } from '@/shared/config'
import { useInFlightGuard } from '@/shared/lib'
import {
  Logo,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from '@/shared/ui'
import {
  ADMIN_NAV,
  isNavItemActive,
  MAIN_NAV,
  type NavItem,
} from '../config/nav'

const SETTINGS_ITEM: NavItem = {
  to: ROUTES.settings,
  label: 'Cài đặt',
  icon: Settings,
}

/**
 * Khung cho mọi trang sau đăng nhập: sidebar (desktop thu gọn được về icon, mobile mở dạng ngăn kéo bằng nút ☰)
 * và thanh trên cùng. `children` là trang, tự có `<main>`.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useSession()
  const chatShown = Boolean(user?.aiChatEnabled)
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <HomeLogo />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Học tập</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {MAIN_NAV.map((item) => (
                  <NavMenuItem key={item.to} item={item} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {hasRole(user, CONTENT_ROLES) && (
            <SidebarGroup>
              <SidebarGroupLabel>Quản trị</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {ADMIN_NAV.map((item) => (
                    <NavMenuItem key={item.to} item={item} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <NavMenuItem item={SETTINGS_ITEM} />
          </SidebarMenu>
          <SidebarSeparator />
          <UserBlock />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset>
        <header className="border-border bg-background sticky top-0 z-10 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b px-2 pt-[env(safe-area-inset-top)] md:static md:border-b-0">
          <SidebarTrigger />
          <Link
            to={ROUTES.home}
            aria-label="TOX, về trang chủ"
            className="md:hidden"
          >
            <Logo variant="mark" title="" className="h-8" />
          </Link>
        </header>
        <PasskeyNudge />
        {/* chừa chỗ cho bong bóng chat (size-14 + lề) để nội dung cuộn qua khỏi nút */}
        <div
          className={
            chatShown
              ? 'pb-[calc(5rem+env(safe-area-inset-bottom))]'
              : undefined
          }
        >
          {children}
        </div>
      </SidebarInset>
      {/* key theo user: đổi tài khoản thì khung chat và hội thoại cũ không còn */}
      {user && chatShown && <AiChatWidget key={user.id} />}
    </SidebarProvider>
  )
}

function HomeLogo() {
  const { state, isMobile, setOpenMobile } = useSidebar()
  const collapsed = state === 'collapsed' && !isMobile
  return (
    <Link
      to={ROUTES.home}
      onClick={() => {
        if (isMobile) setOpenMobile(false)
      }}
      aria-label="TOX, về trang chủ"
      className="flex min-h-11 items-center px-2"
    >
      <Logo variant={collapsed ? 'mark' : 'full'} title="" className="h-8" />
    </Link>
  )
}

function NavMenuItem({ item }: { item: NavItem }) {
  const { pathname } = useLocation()
  const { isMobile, setOpenMobile } = useSidebar()
  const active = isNavItemActive(pathname, item.to)
  const Icon = item.icon
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
        <Link
          to={item.to}
          aria-current={active ? 'page' : undefined}
          onClick={() => {
            if (isMobile) setOpenMobile(false)
          }}
        >
          <Icon strokeWidth={1.75} aria-hidden />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function UserBlock() {
  const { user, refetch } = useSession()
  const signOut = useSignOut()
  const guard = useInFlightGuard()

  async function onSignOut() {
    const sending = guard('sign-out', () => signOut.mutateAsync())
    if (!sending) return
    try {
      await sending
    } catch {
      // Lỗi mạng: vẫn đăng nhập, người dùng bấm lại được (nút mở khóa khi mutation kết thúc)
      return
    }
    // Better Auth tự cập nhật session sau signOut; refetch để chắc chắn giao diện chuyển sang khách
    await refetch()
  }

  return (
    <SidebarMenu>
      {user && (
        <SidebarMenuItem className="flex flex-col px-3 py-1 group-data-[collapsible=icon]:hidden">
          <span className="text-label truncate">{user.name}</span>
          <span className="text-caption text-muted-foreground truncate">
            {user.email}
          </span>
        </SidebarMenuItem>
      )}
      <SidebarMenuItem>
        <SidebarMenuButton
          onClick={onSignOut}
          disabled={signOut.isPending}
          tooltip="Đăng xuất"
        >
          <LogOut strokeWidth={1.75} aria-hidden />
          <span>{signOut.isPending ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
