import { passkeyClient } from '@better-auth/passkey/client'
import { inferAdditionalFields } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { env } from '@/shared/config'

export const authClient = createAuthClient({
  baseURL: env.VITE_API_URL,
  basePath: '/api/v1/auth',
  fetchOptions: { credentials: 'include' },
  plugins: [
    passkeyClient(),
    // Khớp `additionalFields` của backend (cột ai_chat_enabled, role) để `user.aiChatEnabled`, `user.role` có kiểu.
    // `role` chỉ đọc: backend đặt `input: false`, đổi vai trò bằng lệnh setUserRole.
    inferAdditionalFields({
      user: {
        aiChatEnabled: { type: 'boolean', required: false },
        role: { type: 'string', required: false, input: false },
      },
    }),
  ],
})
