import { readStorage, writeStorage } from '@/shared/lib'

const KEY = 'tox:ai-chat-notice'

/** Đã bấm "Đã hiểu" ở thông báo dữ liệu trên trình duyệt này? Storage lỗi thì hiện lại, không sao. */
export function isPrivacyNoticeDismissed(): boolean {
  return readStorage(KEY) === '1'
}

export function dismissPrivacyNotice(): void {
  writeStorage(KEY, '1')
}
