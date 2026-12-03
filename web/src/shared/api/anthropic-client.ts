import Anthropic from '@anthropic-ai/sdk'
import { env } from '@/shared/config'

// SDK Anthropic trỏ vào backend của TOX (backend giữ khóa, cookie phiên xác thực).
export const anthropicClient = new Anthropic({
  baseURL: `${env.VITE_API_URL}/api/v1/ai`,
  apiKey: 'unused',
  dangerouslyAllowBrowser: true,
  maxRetries: 0,
  // Gọi fetch toàn cục tại thời điểm request (không chụp lúc khởi tạo) để test thay được fetch.
  fetch: (input, init) => globalThis.fetch(input, init),
  fetchOptions: { credentials: 'include' },
})

// Backend bỏ qua `model`; SDK vẫn yêu cầu một giá trị.
export const AI_CHAT_PLACEHOLDER_MODEL = 'tox-chat'
