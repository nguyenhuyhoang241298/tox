import { LinkIcon } from 'lucide-react'
import { Link } from 'react-router'
import { ROUTES } from '@/shared/config'
import { Button, StatusPanel } from '@/shared/ui'

/** Màn hình link đặt lại không dùng được (thiếu, hết hạn, đã dùng) + nút xin link mới. */
export function ResetLinkInvalid({ message }: { message: string }) {
  return (
    <StatusPanel
      tone="danger"
      icon={<LinkIcon aria-hidden strokeWidth={1.75} className="size-6" />}
      title="Không đặt lại được mật khẩu"
    >
      <p className="text-body" role="status">
        {message}
      </p>
      <Button asChild className="self-start">
        <Link to={ROUTES.forgotPassword}>Xin link mới</Link>
      </Button>
    </StatusPanel>
  )
}
