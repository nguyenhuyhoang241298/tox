import { z } from 'zod'

export const signUpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập họ và tên')
      .max(100, 'Họ và tên tối đa 100 ký tự'),
    // Bỏ khoảng trắng thừa (vd. dán kèm dấu cách) trước khi kiểm tra; giá trị gửi đi đã trim
    email: z.string().trim().pipe(z.email('Email không hợp lệ')),
    password: z
      .string()
      .min(12, 'Mật khẩu cần ít nhất 12 ký tự')
      .max(128, 'Mật khẩu tối đa 128 ký tự'),
  })
  .refine((v) => v.password.toLowerCase() !== v.email.toLowerCase(), {
    path: ['password'],
    message: 'Mật khẩu không được trùng email',
  })

export type SignUpValues = z.infer<typeof signUpSchema>
