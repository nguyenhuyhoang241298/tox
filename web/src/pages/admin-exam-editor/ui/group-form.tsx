import { zodResolver } from '@hookform/resolvers/zod'
import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  type FieldErrors,
  useFieldArray,
  useForm,
  type UseFormRegister,
} from 'react-hook-form'
import {
  type ExamGroup,
  type GroupInput,
  SET_TYPE_LABELS,
} from '@/entities/exam'
import { useInFlightGuard } from '@/shared/lib'
import {
  Button,
  FormAlert,
  FormField,
  Input,
  NativeSelect,
  Textarea,
} from '@/shared/ui'
import {
  type EditablePart,
  emptyPassage,
  emptyQuestion,
  groupFormSchema,
  type GroupFormValues,
  groupToValues,
  type ReadingSetType,
  setTypeLimits,
  emptyGroupValues,
  valuesToGroupInput,
} from '../model/group-form'
import { QuestionFields, type QuestionsForm } from './question-fields'

const P7_SET_TYPES: ReadingSetType[] = ['single_passage', 'multiple_passages']

/**
 * Form một nhóm câu Part 5–7. `firstNumber` là số câu đầu của nhóm (đang sửa) để đặt tên "Câu 131"…;
 * nhóm mới chưa có số nên dùng "Câu hỏi 1".
 */
export function GroupForm({
  part,
  group,
  firstNumber,
  onSave,
  onCancel,
}: {
  part: EditablePart
  group?: ExamGroup
  firstNumber?: number | null
  /** Lưu thành công thì nơi gọi đóng form; ném lỗi để form hiện câu báo. */
  onSave: (input: GroupInput) => Promise<void>
  onCancel: () => void
}) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<GroupFormValues>({
    resolver: zodResolver(groupFormSchema),
    mode: 'onTouched',
    defaultValues: group ? groupToValues(group) : emptyGroupValues(part),
  })
  const passages = useFieldArray({ control, name: 'passages' })
  const questions = useFieldArray({ control, name: 'questions' })
  const setType = watch('setType')
  const limits = setTypeLimits(setType)
  const guard = useInFlightGuard()
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const first =
      part === 5
        ? 'questions.0.stem'
        : part === 7
          ? 'setType'
          : 'passages.0.kind'
    setFocus(first as 'setType')
  }, [part, setFocus])

  // Đổi loại bộ Part 7: thêm/bớt văn bản và câu hỏi cho vừa giới hạn mới (giữ nội dung đã nhập).
  // Không chạy lúc mở form: nhóm cũ ngoài giới hạn giữ nguyên để người soạn tự sửa (form báo lỗi số lượng)
  const shapedFor = useRef(setType)
  useEffect(() => {
    if (shapedFor.current === setType) return
    shapedFor.current = setType
    const [minP, maxP] = limits.passages
    for (let n = passages.fields.length; n < minP; n++)
      passages.append(emptyPassage(), { shouldFocus: false })
    if (passages.fields.length > maxP)
      passages.remove(range(maxP, passages.fields.length))
    const [minQ, maxQ] = limits.questions
    for (let n = questions.fields.length; n < minQ; n++)
      questions.append(emptyQuestion(), { shouldFocus: false })
    if (questions.fields.length > maxQ)
      questions.remove(range(maxQ, questions.fields.length))
    // Chỉ chạy khi đổi loại bộ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setType])

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const parsed = groupFormSchema.parse(values)
    const saving = guard('save-group', () =>
      onSave(valuesToGroupInput(parsed, group)),
    )
    if (!saving) return
    try {
      await saving
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không lưu được nhóm câu. Thử lại.',
      )
    }
  })

  const busy = isSubmitting
  const rootError =
    errors.questions?.root?.message ??
    errors.questions?.message ??
    errors.passages?.root?.message ??
    errors.passages?.message ??
    errors.setType?.message
  const questionLabel = (index: number) =>
    firstNumber ? `Câu ${firstNumber + index}` : `Câu hỏi ${index + 1}`

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {formError && <FormAlert>{formError}</FormAlert>}
      {rootError && <FormAlert>{rootError}</FormAlert>}

      {part === 7 && (
        <FormField
          id="group-set-type"
          label="Loại bộ"
          description="Bộ 1 văn bản: 2–4 câu. Bộ 2–3 văn bản: 5 câu."
        >
          <NativeSelect {...register('setType')}>
            {P7_SET_TYPES.map((type) => (
              <option key={type} value={type}>
                {SET_TYPE_LABELS[type]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}

      {passages.fields.map((field, index) => (
        <fieldset
          key={field.id}
          className="border-border flex flex-col gap-4 rounded-lg border p-4"
        >
          <legend className="text-h3 px-1">
            {passages.fields.length > 1 ? `Văn bản ${index + 1}` : 'Văn bản'}
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id={`p${index}-kind`}
              label="Loại văn bản"
              description="Ví dụ: email, thông báo, quảng cáo, bài báo, tin nhắn."
              error={errors.passages?.[index]?.kind?.message}
            >
              <Input
                autoComplete="off"
                {...register(`passages.${index}.kind`)}
              />
            </FormField>
            <FormField
              id={`p${index}-title`}
              label="Tiêu đề (không bắt buộc)"
              error={errors.passages?.[index]?.title?.message}
            >
              <Input
                autoComplete="off"
                {...register(`passages.${index}.title`)}
              />
            </FormField>
          </div>
          <FormField
            id={`p${index}-text`}
            label="Nội dung"
            description={
              setType === 'text_completion'
                ? 'Đánh dấu 4 chỗ trống bằng {{1}}, {{2}}, {{3}}, {{4}} theo thứ tự.'
                : undefined
            }
            error={errors.passages?.[index]?.text?.message}
          >
            <Textarea rows={8} {...register(`passages.${index}.text`)} />
          </FormField>
          {passages.fields.length > limits.passages[0] && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              onClick={() => passages.remove(index)}
            >
              <Minus strokeWidth={1.75} aria-hidden />
              Bỏ văn bản {index + 1}
            </Button>
          )}
        </fieldset>
      ))}
      {passages.fields.length < limits.passages[1] && part === 7 && (
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => passages.append(emptyPassage())}
        >
          <Plus strokeWidth={1.75} aria-hidden />
          Thêm văn bản
        </Button>
      )}

      {questions.fields.map((field, index) => (
        <div key={field.id} className="flex flex-col gap-2">
          <QuestionBlock
            index={index}
            label={questionLabel(index)}
            part={part}
            register={register as unknown as UseFormRegister<QuestionsForm>}
            errors={errors as FieldErrors<QuestionsForm>}
          />
          {questions.fields.length > limits.questions[0] && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              onClick={() => questions.remove(index)}
            >
              <Minus strokeWidth={1.75} aria-hidden />
              Bỏ {questionLabel(index).toLowerCase()}
            </Button>
          )}
        </div>
      ))}
      {questions.fields.length < limits.questions[1] && (
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => questions.append(emptyQuestion())}
        >
          <Plus strokeWidth={1.75} aria-hidden />
          Thêm câu hỏi
        </Button>
      )}

      <div className="bg-background sticky bottom-0 flex flex-wrap gap-3 py-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu nhóm câu'}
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
  )
}

function QuestionBlock({
  part,
  ...props
}: Omit<
  Parameters<typeof QuestionFields>[0],
  'stemLabel' | 'stemDescription'
> & {
  part: EditablePart
}) {
  if (part === 5) {
    return (
      <QuestionFields
        {...props}
        stemLabel="Câu có chỗ trống"
        stemDescription="Đánh dấu chỗ trống bằng _____ (5 dấu gạch dưới)."
      />
    )
  }
  if (part === 6) {
    return (
      <QuestionFields
        {...props}
        stemLabel="Câu hỏi (không bắt buộc)"
        stemDescription="Để trống nếu chỉ điền vào chỗ trống trong văn bản."
      />
    )
  }
  return <QuestionFields {...props} stemLabel="Câu hỏi" />
}

function range(from: number, to: number) {
  return Array.from({ length: to - from }, (_, i) => from + i)
}
