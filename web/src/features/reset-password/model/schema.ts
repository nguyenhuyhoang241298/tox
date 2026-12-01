import { z } from 'zod'
import { newPasswordSchema } from '@/shared/lib'

export const resetPasswordSchema = z.object({
  newPassword: newPasswordSchema,
})

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
