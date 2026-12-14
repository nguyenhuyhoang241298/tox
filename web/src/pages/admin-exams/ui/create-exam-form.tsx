import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { type ExamDetail, useCreateExam } from '@/entities/exam'
import { useInFlightGuard } from '@/shared/lib'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormAlert,
  FormField,
  Input,
  Textarea,
} from '@/shared/ui'
import { useSessionExpiry } from '../lib/use-session-expiry'
import { createExamSchema, type CreateExamValues } from '../model/schema'

/** Form tạo đề nháp. Bấm hai lần liền chỉ gửi một request (khóa từ lúc bấm tới khi API trả về). */
export function CreateExamForm({
  onCreated,
  onCancel,
}: {
  onCreated: (exam: ExamDetail) => void
  onCancel: () => void
}) {
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<CreateExamValues>({
    resolver: zodResolver(createExamSchema),
    mode: 'onTouched',
    defaultValues: { title: '', description: '' },
  })
  const createExam = useCreateExam()
  const guard = useInFlightGuard()
  const [formError, setFormError] = useState<string | null>(null)
  const busy = isSubmitting || createExam.isPending
  const handleExpiry = useSessionExpiry()

  // Mở form thì đưa con trỏ vào ô tiêu đề (người dùng bàn phím, trình đọc màn hình không phải tìm lại từ đầu)
  useEffect(() => {
    setFocus('title')
  }, [setFocus])

  const onSubmit = handleSubmit(async ({ title, description }) => {
    setFormError(null)
    const sending = guard('create-exam', () =>
      createExam.mutateAsync({ title, description: description || null }),
    )
    if (!sending) return
    try {
      onCreated(await sending)
    } catch (err) {
      if (handleExpiry(err)) return
      setFormError(
        err instanceof Error ? err.message : 'Không tạo được đề. Thử lại.',
      )
    }
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo đề mới</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <FormField
            id="exam-title"
            label="Tiêu đề"
            description='Ví dụ: "Đề luyện thi TOEIC® số 1".'
            error={errors.title?.message}
          >
            <Input autoComplete="off" {...register('title')} />
          </FormField>
          <FormField
            id="exam-description"
            label="Mô tả (không bắt buộc)"
            error={errors.description?.message}
          >
            <Textarea {...register('description')} />
          </FormField>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang tạo…' : 'Tạo đề nháp'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onCancel}
              disabled={busy}
            >
              Hủy
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
