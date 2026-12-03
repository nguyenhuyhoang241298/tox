import { z } from 'zod'

// Build arg rỗng (`VITE_X=`) vẫn vào import.meta.env dưới dạng ''. Coi '' là chưa đặt để dùng mặc định,
// thay vì zod ném lỗi lúc nạp module (trang trắng).
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema)

export const envSchema = z.object({
  VITE_API_URL: optional(z.string().url().default('http://localhost:8080')),
  // Site key Turnstile; mặc định là site key test luôn pass của Cloudflare (local, test).
  // Production bắt buộc đặt (CI chặn build khi thiếu, xem deploy/README.md)
  VITE_TURNSTILE_SITE_KEY: optional(
    z.string().min(1).default('1x00000000000000000000AA'),
  ),
  // Hiện nút "Tiếp tục với Google"; chỉ chuỗi "true" mới bật. Bật cùng lúc với GOOGLE_CLIENT_ID/SECRET ở backend
  VITE_GOOGLE_ENABLED: optional(
    z.enum(['true', 'false']).default('false'),
  ).transform((v) => v === 'true'),
})

export const env = envSchema.parse(import.meta.env)
