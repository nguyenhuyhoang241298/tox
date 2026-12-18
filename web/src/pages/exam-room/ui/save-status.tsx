import { CloudOff, Check, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { SaveStatus } from '../model/use-autosave'

/** Trạng thái lưu nhỏ trên thanh trên (màn hình rộng). Mất mạng và lỗi có thêm dải báo riêng ở `SaveBanner`. */
export function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === 'saved') {
    return (
      <span className="text-label text-muted-foreground hidden items-center gap-1.5 md:inline-flex">
        <Check className="size-4" strokeWidth={1.75} aria-hidden />
        Đã lưu
      </span>
    )
  }
  if (status === 'saving') {
    return (
      <span className="text-label text-muted-foreground hidden items-center gap-1.5 md:inline-flex">
        <LoaderCircle
          className="size-4 motion-safe:animate-spin"
          strokeWidth={1.75}
          aria-hidden
        />
        Đang lưu…
      </span>
    )
  }
  return null
}

/** Dải báo dưới thanh trên khi mất mạng hoặc server chưa nhận đáp án. */
export function SaveBanner({ status }: { status: SaveStatus }) {
  if (status === 'offline') {
    return (
      <p
        role="status"
        className="bg-warning-soft text-warning text-label flex items-center gap-2 px-4 py-2"
      >
        <CloudOff className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        Đang mất mạng, đáp án vẫn được giữ trên máy này.
      </p>
    )
  }
  if (status === 'error') {
    return (
      <p
        role="status"
        className="bg-warning-soft text-warning text-label flex items-center gap-2 px-4 py-2"
      >
        <TriangleAlert
          className="size-4 shrink-0"
          strokeWidth={1.75}
          aria-hidden
        />
        Chưa lưu được lên máy chủ. Đáp án vẫn giữ trên máy này và sẽ được gửi
        lại.
      </p>
    )
  }
  return null
}
