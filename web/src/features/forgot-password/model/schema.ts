import { z } from 'zod'

export const forgotPasswordSchema = z.object({
  // Bỏ khoảng trắng thừa (vd. dán kèm dấu cách); server tự chuyển chữ thường
  email: z.string().trim().pipe(z.email('Email không hợp lệ')),
})

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>
