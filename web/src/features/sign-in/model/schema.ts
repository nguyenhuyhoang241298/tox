import { z } from 'zod'

export const signInSchema = z.object({
  // Bỏ khoảng trắng thừa (vd. dán kèm dấu cách); server tự chuyển chữ thường
  email: z.string().trim().pipe(z.email('Email không hợp lệ')),
  // Không kiểm độ dài: mật khẩu cũ có thể theo chính sách khác, server quyết định
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
})

export type SignInValues = z.infer<typeof signInSchema>
