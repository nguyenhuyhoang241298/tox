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
  ACCENT_LABELS,
  ACCENTS,
  type ExamGroup,
  GENDER_LABELS,
  GENDERS,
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
  defaultSpeaker,
  emptyListeningValues,
  emptyTurn,
  GRAPHIC_TYPES,
  IMAGE_SOURCES,
  type ListeningFormValues,
  listeningFormSchema,
  listeningGroupToValues,
  type ListeningPart,
  type ListeningSetType,
  listeningValuesToGroupInput,
  optionLettersFor,
  speakerCount,
} from '../model/listening-form'
import { CheckField } from './check-field'
import { QuestionFields, type QuestionsForm } from './question-fields'

const P3_SET_TYPES: ListeningSetType[] = [
  'conversation',
  'conversation_three_speakers',
]

const FIRST_FIELD: Record<ListeningPart, string> = {
  1: 'image.url',
  2: 'speakers.0.gender',
  3: 'setType',
  4: 'talkType',
}

/**
 * Form một nhóm câu Part 1–4: ảnh (Part 1), người nói và giọng, kịch bản lượt thoại và đồ họa (Part 3–4),
 * các câu hỏi. `firstNumber` là số câu đầu của nhóm đang sửa để đặt tên "Câu 32"…
 */
export function ListeningGroupForm({
  part,
  group,
  firstNumber,
  onSave,
  onCancel,
}: {
  part: ListeningPart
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
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ListeningFormValues>({
    resolver: zodResolver(listeningFormSchema),
    mode: 'onTouched',
    defaultValues: group
      ? listeningGroupToValues(group)
      : emptyListeningValues(part),
  })
  const speakers = useFieldArray({ control, name: 'speakers' })
  const script = useFieldArray({ control, name: 'script' })
  const questions = useFieldArray({ control, name: 'questions' })
  const setType = watch('setType')
  const roles = watch('speakers').map((s) => s.role.trim())
  const turnSpeakers = watch('script').map((t) => t.speaker)
  const roleOptions = [...new Set(roles.filter(Boolean))]
  const hasGraphic = watch('hasGraphic')
  const guard = useInFlightGuard()
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setFocus(FIRST_FIELD[part] as 'setType')
  }, [part, setFocus])

  // Đổi hội thoại 2 ↔ 3 người: thêm hoặc bỏ người nói cuối (lượt thoại của vai bị bỏ sẽ báo lỗi để người soạn
  // tự gán lại). Không chạy lúc mở form.
  const shapedFor = useRef(setType)
  useEffect(() => {
    if (shapedFor.current === setType) return
    shapedFor.current = setType
    const count = speakerCount(setType)
    for (let n = speakers.fields.length; n < count; n++)
      speakers.append(defaultSpeaker(setType, n), { shouldFocus: false })
    if (speakers.fields.length > count)
      speakers.remove(range(count, speakers.fields.length))
    // Chỉ chạy khi đổi loại hội thoại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setType])

  // Đổi mã vai: các lượt thoại đang gán vai cũ đi theo vai mới (chỉ khi đổi từ một mã sang mã khác)
  const rolesKey = roles.join('\u0000')
  const previousRoles = useRef(roles)
  useEffect(() => {
    const before = previousRoles.current
    previousRoles.current = roles
    if (before.length !== roles.length) return
    const changed = roles.flatMap((role, i) => (role !== before[i] ? [i] : []))
    if (changed.length !== 1) return
    const from = before[changed[0]!]
    const to = roles[changed[0]!]
    if (!from || !to || before.includes(to)) return
    getValues('script').forEach((turn, i) => {
      if (turn.speaker === from) setValue(`script.${i}.speaker`, to)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolesKey])

  const removeTurn = (index: number) => {
    script.remove(index)
    setFocus(`script.${Math.max(0, index - 1)}.text`)
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const parsed = listeningFormSchema.parse(values)
    const saving = guard('save-group', () =>
      onSave(listeningValuesToGroupInput(parsed, group)),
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

  const rootError =
    errors.questions?.root?.message ??
    errors.questions?.message ??
    errors.speakers?.root?.message ??
    errors.speakers?.message ??
    errors.setType?.message
  const scriptError = errors.script?.root?.message ?? errors.script?.message
  const questionLabel = (index: number) =>
    firstNumber ? `Câu ${firstNumber + index}` : `Câu hỏi ${index + 1}`
  const speakerLegend = (index: number) => {
    if (speakers.fields.length === 1)
      return part === 1 ? 'Người đọc' : 'Người nói'
    if (part === 2 && index < 2) return index === 0 ? 'Người hỏi' : 'Người đáp'
    return `Người nói ${index + 1}`
  }
  const questionRegister = register as unknown as UseFormRegister<QuestionsForm>
  const questionErrors = errors as FieldErrors<QuestionsForm>
  const busy = isSubmitting

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {formError && <FormAlert>{formError}</FormAlert>}
      {rootError && <FormAlert>{rootError}</FormAlert>}

      {part === 3 && (
        <FormField
          id="group-set-type"
          label="Loại hội thoại"
          description="Part 3 nên có ít nhất một hội thoại 3 người."
        >
          <NativeSelect {...register('setType')}>
            {P3_SET_TYPES.map((type) => (
              <option key={type} value={type}>
                {SET_TYPE_LABELS[type]}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      )}

      {part === 1 && (
        <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-4">
          <legend className="text-h3 px-1">Ảnh</legend>
          <FormField
            id="image-url"
            label="Địa chỉ ảnh"
            description="Ảnh có người hoặc vật rõ ràng. Có thể để trống khi lưu nháp, đề chỉ xuất bản được khi đủ ảnh."
            error={errors.image?.url?.message}
          >
            <Input
              type="url"
              inputMode="url"
              autoComplete="off"
              {...register('image.url')}
            />
          </FormField>
          <FormField
            id="image-alt"
            label="Mô tả ảnh"
            description="Một câu tiếng Việt cho người không xem được ảnh."
            error={errors.image?.altText?.message}
          >
            <Input autoComplete="off" {...register('image.altText')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="image-source" label="Nguồn ảnh">
              <NativeSelect {...register('image.source')}>
                {Object.entries(IMAGE_SOURCES).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id="image-license"
              label="Giấy phép (không bắt buộc)"
              error={errors.image?.license?.message}
            >
              <Input autoComplete="off" {...register('image.license')} />
            </FormField>
          </div>
        </fieldset>
      )}

      {part === 4 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="talk-type"
            label="Loại bài nói (không bắt buộc)"
            description="Ví dụ: thông báo, quảng cáo, tin nhắn thoại, bản tin."
            error={errors.talkType?.message}
          >
            <Input autoComplete="off" {...register('talkType')} />
          </FormField>
          <FormField
            id="talk-intro"
            label="Câu giới thiệu (không bắt buộc)"
            description="Để trống thì tự tạo khi làm audio."
            error={errors.intro?.message}
          >
            <Input autoComplete="off" {...register('intro')} />
          </FormField>
        </div>
      )}
      {part === 3 && (
        <FormField
          id="topic"
          label="Chủ đề (không bắt buộc)"
          error={errors.topic?.message}
        >
          <Input autoComplete="off" {...register('topic')} />
        </FormField>
      )}

      {speakers.fields.map((field, index) => {
        const e = errors.speakers?.[index]
        const id = (name: string) => `s${index}-${name}`
        return (
          <fieldset
            key={field.id}
            className="border-border flex flex-col gap-4 rounded-lg border p-4"
          >
            <legend className="text-h3 px-1">{speakerLegend(index)}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {part >= 3 && (
                <FormField
                  id={id('role')}
                  label="Mã vai"
                  description="Dùng trong kịch bản, ví dụ M, W, M2."
                  error={e?.role?.message}
                >
                  <Input
                    autoComplete="off"
                    {...register(`speakers.${index}.role`)}
                  />
                </FormField>
              )}
              <FormField
                id={id('gender')}
                label="Giới tính"
                error={e?.gender?.message}
              >
                <NativeSelect {...register(`speakers.${index}.gender`)}>
                  <option value="">Chọn giới tính</option>
                  {GENDERS.map((gender) => (
                    <option key={gender} value={gender}>
                      {GENDER_LABELS[gender]}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField
                id={id('accent')}
                label="Giọng"
                error={e?.accent?.message}
              >
                <NativeSelect {...register(`speakers.${index}.accent`)}>
                  <option value="">Chọn giọng</option>
                  {ACCENTS.map((accent) => (
                    <option key={accent} value={accent}>
                      {ACCENT_LABELS[accent]}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
            {speakers.fields.length > speakerCount(setType) && (
              <Button
                type="button"
                variant="secondary"
                className="self-start"
                onClick={() => speakers.remove(index)}
              >
                <Minus strokeWidth={1.75} aria-hidden />
                Bỏ {speakerLegend(index).toLowerCase()}
              </Button>
            )}
          </fieldset>
        )
      })}

      {part >= 3 && (
        <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-4">
          <legend className="text-h3 px-1">Kịch bản</legend>
          <p className="text-caption text-muted-foreground">
            Nên dài 90–115 từ
            {part === 3 ? ', 4–8 lượt thoại' : ''}.
          </p>
          {scriptError && <FormAlert>{scriptError}</FormAlert>}
          <ol className="flex flex-col gap-4">
            {script.fields.map((field, index) => {
              const e = errors.script?.[index]
              return (
                <li key={field.id} className="flex flex-col gap-2">
                  <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                    <FormField
                      id={`t${index}-speaker`}
                      label={`Lượt ${index + 1}: người nói`}
                      error={e?.speaker?.message}
                    >
                      <NativeSelect {...register(`script.${index}.speaker`)}>
                        <option value="">Chọn người nói</option>
                        {/* Vai đã bỏ hoặc đổi tên vẫn là một lựa chọn (cùng key) để hiện đúng giá trị đang lưu;
                            form báo lỗi để gán lại */}
                        {speakerChoices(roleOptions, turnSpeakers[index]).map(
                          ({ value, label }) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ),
                        )}
                      </NativeSelect>
                    </FormField>
                    <FormField
                      id={`t${index}-text`}
                      label={`Lượt ${index + 1}: lời thoại`}
                      error={e?.text?.message}
                    >
                      <Textarea
                        rows={2}
                        {...register(`script.${index}.text`)}
                      />
                    </FormField>
                  </div>
                  {script.fields.length > 1 && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="self-start"
                      onClick={() => removeTurn(index)}
                    >
                      <Minus strokeWidth={1.75} aria-hidden />
                      Bỏ lượt {index + 1}
                    </Button>
                  )}
                </li>
              )
            })}
          </ol>
          <Button
            type="button"
            variant="secondary"
            className="self-start"
            onClick={() =>
              script.append(
                emptyTurn(
                  roleOptions[script.fields.length % roleOptions.length] ?? '',
                ),
                { focusName: `script.${script.fields.length}.text` },
              )
            }
          >
            <Plus strokeWidth={1.75} aria-hidden />
            Thêm lượt thoại
          </Button>
        </fieldset>
      )}

      {part >= 3 && (
        <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-4">
          <legend className="text-h3 px-1">Đồ họa</legend>
          <CheckField
            id="has-graphic"
            label="Có đồ họa"
            description="Bảng, lịch, bản đồ… người thi xem khi nghe. Audio không đọc phần này."
            {...register('hasGraphic')}
          />
          {hasGraphic && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="graphic-type" label="Loại đồ họa">
                  <NativeSelect {...register('graphic.type')}>
                    {Object.entries(GRAPHIC_TYPES).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </NativeSelect>
                </FormField>
                <FormField
                  id="graphic-title"
                  label="Tiêu đề (không bắt buộc)"
                  error={errors.graphic?.title?.message}
                >
                  <Input autoComplete="off" {...register('graphic.title')} />
                </FormField>
              </div>
              <FormField
                id="graphic-text"
                label="Nội dung đồ họa"
                description="Mỗi dòng một hàng, ngăn cột bằng dấu |."
                error={errors.graphic?.text?.message}
              >
                <Textarea rows={5} {...register('graphic.text')} />
              </FormField>
            </>
          )}
        </fieldset>
      )}

      {questions.fields.map((field, index) => {
        const e = errors.questions?.[index]
        return (
          <QuestionFields
            key={field.id}
            index={index}
            label={questionLabel(index)}
            stemLabel={
              part === 1
                ? undefined
                : part === 2
                  ? 'Câu hỏi hoặc câu nói'
                  : 'Câu hỏi'
            }
            letters={optionLettersFor(part)}
            optionLabel={(letter) =>
              part === 1
                ? `Câu mô tả ${letter}`
                : part === 2
                  ? `Phản hồi ${letter}`
                  : `Lựa chọn ${letter}`
            }
            register={questionRegister}
            errors={questionErrors}
          >
            {part === 2 && (
              <CheckField
                id={`q${index}-indirect`}
                label="Đáp án đúng là phản hồi gián tiếp"
                description="Part 2 nên có từ 30% câu trả lời gián tiếp trở lên."
                {...register(`questions.${index}.isIndirect`)}
              />
            )}
            {part >= 3 && (
              <>
                <CheckField
                  id={`q${index}-graphic`}
                  label="Câu hỏi dựa vào đồ họa"
                  error={e?.isGraphic?.message}
                  {...register(`questions.${index}.isGraphic`)}
                />
                <FormField
                  id={`q${index}-quote`}
                  label="Câu trích cho câu hỏi hàm ý (không bắt buộc)"
                  description="Chép nguyên văn từ một lượt thoại, ví dụ: We're fully booked."
                  error={e?.implicationQuote?.message}
                >
                  <Input
                    autoComplete="off"
                    {...register(`questions.${index}.implicationQuote`)}
                  />
                </FormField>
              </>
            )}
          </QuestionFields>
        )
      })}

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

function speakerChoices(roles: string[], current: string | undefined) {
  const choices = roles.map((role) => ({ value: role, label: role }))
  if (current && !roles.includes(current))
    choices.push({
      value: current,
      label: `${current} (không còn trong danh sách)`,
    })
  return choices
}

function range(from: number, to: number) {
  return Array.from({ length: to - from }, (_, i) => from + i)
}
