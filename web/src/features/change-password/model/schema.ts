import { z } from 'zod'
import { newPasswordSchema } from '@/shared/lib'

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại'),
    newPassword: newPasswordSchema,
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  })

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
