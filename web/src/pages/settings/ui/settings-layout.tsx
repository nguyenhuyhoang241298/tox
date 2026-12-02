import { NavLink, Outlet } from 'react-router'
import { ROUTES } from '@/shared/config'
import { cn } from '@/shared/lib'
import { SETTINGS_SECTIONS } from '../config/sections'

/**
 * Trang Cài đặt: tiêu đề, menu các mục (dọc bên trái trên desktop, dãy tab ngang trên mobile) và mục đang mở.
 * Mỗi mục là một route con, nội dung do trang của mục đó dựng.
 */
export function SettingsLayout() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
      <h1 className="text-h1">Cài đặt</h1>
      <div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
        <nav aria-label="Mục cài đặt" className="md:w-56 md:shrink-0">
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-col md:gap-2 md:px-0">
            {SETTINGS_SECTIONS.map(({ path, title, icon: Icon }) => (
              <li key={path} className="shrink-0">
                <NavLink
                  to={`${ROUTES.settings}/${path}`}
                  className={({ isActive }) =>
                    cn(
                      'text-body flex min-h-11 items-center gap-3 rounded-md px-3 whitespace-nowrap',
                      isActive
                        ? 'bg-muted text-primary font-semibold'
                        : 'text-foreground hover:bg-muted',
                    )
                  }
                >
                  <Icon
                    className="size-5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  {title}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1 md:max-w-[720px]">
          <Outlet />
        </div>
      </div>
    </main>
  )
}
