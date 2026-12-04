import Anthropic from '@anthropic-ai/sdk'

export const AI_CHAT_MAX_USER_CHARS = 2000
/** Phản chiếu giới hạn backend (`aiChatModel.ts`): tin AI dài hơn bị cắt trước khi gửi lại làm lịch sử. */
export const AI_CHAT_MAX_ASSISTANT_CHARS = 8000

export const AI_CHAT_COPY = {
  openLabel: 'Mở trợ lý AI',
  tooltip: 'Trợ lý AI',
  title: 'Trợ lý TOX',
  newChat: 'Cuộc trò chuyện mới',
  close: 'Đóng',
  greeting:
    'Chào bạn! Mình là trợ lý TOX, giúp bạn học tiếng Anh và luyện thi TOEIC. Bạn muốn hỏi gì?',
  suggestions: [
    'Phân biệt affect và effect',
    'Mẹo làm Part 5 nhanh hơn',
    'Chữa giúp mình một câu tiếng Anh',
  ],
  placeholder: 'Hỏi về tiếng Anh hoặc TOEIC…',
  send: 'Gửi',
  stop: 'Dừng',
  footer: 'AI có thể sai. Hãy kiểm tra lại thông tin quan trọng.',
  privacyNotice:
    'Đừng gửi thông tin cá nhân như họ tên đầy đủ, số điện thoại, địa chỉ trong cuộc trò chuyện.',
  privacyAck: 'Đã hiểu',
  stopped: 'Đã dừng.',
  truncated: 'Câu trả lời bị cắt ngắn.',
  refused:
    'Mình không thể trả lời câu này. Hãy hỏi về tiếng Anh hoặc TOEIC nhé.',
  retry: 'Thử lại',
  errors: {
    unauthorized: 'Phiên đăng nhập đã hết, hãy đăng nhập lại.',
    rateLimited: 'Bạn đã gửi quá nhiều tin nhắn, hãy thử lại sau ít phút.',
    unavailable: 'Trợ lý AI tạm thời chưa sẵn sàng.',
    tooLong:
      'Cuộc trò chuyện quá dài. Hãy bấm Cuộc trò chuyện mới để bắt đầu lại.',
    generic: 'Không kết nối được trợ lý AI, thử lại sau.',
  },
  settings: {
    section: 'Trợ lý AI',
    sectionDescription: 'Bong bóng chat với trợ lý học tiếng Anh.',
    cardTitle: 'Bong bóng chat AI',
    cardDescription: 'Hiện nút trợ lý AI ở góc dưới bên phải màn hình.',
    switchLabel: 'Hiện bong bóng chat AI',
    saving: 'Đang lưu…',
  },
} as const

export function toAiChatErrorMessage(error: unknown): string {
  const { errors } = AI_CHAT_COPY
  if (error instanceof Anthropic.APIError) {
    if (error.status === 400) return errors.tooLong
    if (error.status === 401) return errors.unauthorized
    if (error.status === 429) return errors.rateLimited
    if (error.status === 503) return errors.unavailable
    // Lỗi giữa stream (`event: error`) không có HTTP status; backend gửi api_error/overloaded_error.
    const type = (error.error as { error?: { type?: string } } | undefined)
      ?.error?.type
    if (
      error.status === undefined &&
      (type === 'api_error' || type === 'overloaded_error')
    )
      return errors.unavailable
  }
  return errors.generic
}
