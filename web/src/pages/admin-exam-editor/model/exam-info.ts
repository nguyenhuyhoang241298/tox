import { z } from 'zod'

/** Khớp `ExamBodySchema` của backend (tiêu đề 1–200 ký tự, mô tả tối đa 2000, rỗng thành null). */
export const examInfoSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Nhập tiêu đề đề thi.')
    .max(200, 'Tiêu đề tối đa 200 ký tự.'),
  description: z.string().trim().max(2000, 'Mô tả tối đa 2000 ký tự.'),
})

export type ExamInfoValues = z.infer<typeof examInfoSchema>
