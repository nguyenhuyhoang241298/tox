import { isSessionNotFresh, type Notice } from '@/shared/lib'
import { REAUTH_MESSAGE } from '../ui/reauth-action'

/**
 * Câu báo lỗi của một thao tác cần phiên fresh: 403 `SESSION_NOT_FRESH` thành lời mời đăng nhập lại (hiện cùng nút
 * "Đăng nhập lại" của `NoticeAlert`), lỗi khác dùng `text`.
 */
export function toErrorNotice(err: unknown, text: string): Notice {
  return isSessionNotFresh(err)
    ? { variant: 'error', text: REAUTH_MESSAGE, reauth: true }
    : { variant: 'error', text }
}
