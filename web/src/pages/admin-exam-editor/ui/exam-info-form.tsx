import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { ExamDetail, ExamInput } from '@/entities/exam'
import { useInFlightGuard } from '@/shared/lib'
import { Button, FormAlert, FormField, Input, Textarea } from '@/shared/ui'
import { examInfoSchema, type ExamInfoValues } from '../model/exam-info'

/** Sửa tiêu đề và mô tả đề (PATCH /:id). */
export function ExamInfoForm({
  exam,
  onSave,
  onCancel,
}: {
  exam: ExamDetail
  onSave: (input: ExamInput) => Promise<void>
  onCancel: () => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ExamInfoValues>({
    resolver: zodResolver(examInfoSchema),
    mode: 'onTouched',
    defaultValues: { title: exam.title, description: exam.description ?? '' },
  })
  const guard = useInFlightGuard()
  const [formError, setFormError] = useState<string | null>(null)

  const onSubmit = handleSubmit(async ({ title, description }) => {
    setFormError(null)
    const saving = guard('save-exam-info', () =>
      onSave({ title, description: description || null }),
    )
    if (!saving) return
    try {
      await saving
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không lưu được. Thử lại.',
      )
    }
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField id="info-title" label="Tiêu đề" error={errors.title?.message}>
        <Input autoComplete="off" {...register('title')} />
      </FormField>
      <FormField
        id="info-description"
        label="Mô tả (không bắt buộc)"
        error={errors.description?.message}
      >
        <Textarea rows={4} {...register('description')} />
      </FormField>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Đang lưu…' : 'Lưu'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Hủy
        </Button>
      </div>
    </form>
  )
}
