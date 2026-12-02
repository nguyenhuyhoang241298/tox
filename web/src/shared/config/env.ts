import { z } from 'zod'

const schema = z.object({
  VITE_API_URL: z.string().url().default('http://localhost:8080'),
  // Site key Turnstile; mặc định là site key test luôn pass của Cloudflare (local, test)
  VITE_TURNSTILE_SITE_KEY: z
    .string()
    .min(1)
    .default('1x00000000000000000000AA'),
})

export const env = schema.parse(import.meta.env)
