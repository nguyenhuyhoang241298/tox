import { passkeyClient } from '@better-auth/passkey/client'
import { createAuthClient } from 'better-auth/react'
import { env } from '@/shared/config'

export const authClient = createAuthClient({
  baseURL: env.VITE_API_URL,
  basePath: '/api/v1/auth',
  fetchOptions: { credentials: 'include' },
  plugins: [passkeyClient()],
})
