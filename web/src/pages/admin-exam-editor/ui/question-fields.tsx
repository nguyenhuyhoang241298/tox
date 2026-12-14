import { CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { OPTION_LETTERS, type OptionLetter } from '@/entities/exam'
import { cn } from '@/shared/lib'
import { FormField, Input, Label, NativeSelect, Textarea } from '@/shared/ui'
import { DIFFICULTY_LABELS, type QuestionValues } from '../model/group-form'

/** Phần form mà ô câu hỏi dùng: form Part 1–4 và Part 5–7 đều có `questions` dạng này. */
export type QuestionsForm = { questions: QuestionValues[] }

/** Các ô của một câu hỏi: câu hỏi, các lựa chọn, đáp án, độ khó, kỹ năng, giải thích. */
export function QuestionFields({
  index,
  label,
  stemLabel,
  stemDescription,
  letters = OPTION_LETTERS,
  optionLabel = (letter) => `Lựa chọn ${letter}`,
  children,
  register,
  errors,
}: {
  index: number
  /** Ví dụ "Câu 101" hoặc "Câu hỏi 2". */
  label: string
  /** Bỏ trống: câu không có phần câu hỏi (Part 1). */
  stemLabel?: string
  stemDescription?: string
  letters?: readonly OptionLetter[]
  optionLabel?: (letter: OptionLetter) => string
  /** Ô riêng của loại câu (câu đồ họa, câu trích…), đặt sau đáp án. */
  children?: ReactNode
  register: UseFormRegister<QuestionsForm>
  errors: FieldErrors<QuestionsForm>
}) {
  const id = (name: string) => `q${index}-${name}`
  const e = errors.questions?.[index]
  const answerError = e?.answer?.message
  return (
    <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-4">
      <legend className="text-h3 px-1">{label}</legend>
      {stemLabel && (
        <FormField
          id={id('stem')}
          label={stemLabel}
          description={stemDescription}
          error={e?.stem?.message}
        >
          <Textarea rows={2} {...register(`questions.${index}.stem`)} />
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {letters.map((letter) => (
          <FormField
            key={letter}
            id={id(`option-${letter}`)}
            label={optionLabel(letter)}
            error={e?.options?.[letter]?.message}
          >
            <Input
              autoComplete="off"
              {...register(`questions.${index}.options.${letter}`)}
            />
          </FormField>
        ))}
      </div>
      <fieldset
        className="flex flex-col gap-1.5"
        aria-describedby={answerError ? id('answer-error') : undefined}
      >
        <legend className="text-label mb-1.5 font-semibold">Đáp án đúng</legend>
        <div className="flex flex-wrap gap-2">
          {letters.map((letter) => (
            <Label
              key={letter}
              className={cn(
                'border-input bg-card has-[:checked]:border-primary has-[:checked]:bg-primary-soft flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md border px-3',
                'has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-2',
              )}
            >
              <input
                type="radio"
                value={letter}
                className="accent-primary size-4"
                aria-invalid={!!answerError}
                {...register(`questions.${index}.answer`)}
              />
              {letter}
            </Label>
          ))}
        </div>
        {answerError && (
          <p
            id={id('answer-error')}
            role="alert"
            className="text-label text-danger flex items-start gap-1.5"
          >
            <CircleAlert
              aria-hidden
              strokeWidth={1.75}
              className="mt-px size-4 shrink-0"
            />
            {answerError}
          </p>
        )}
      </fieldset>
      {children}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={id('difficulty')}
          label="Độ khó (không bắt buộc)"
          error={e?.difficulty?.message}
        >
          <NativeSelect {...register(`questions.${index}.difficulty`)}>
            <option value="">Chưa chọn</option>
            {Object.entries(DIFFICULTY_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          id={id('skill')}
          label="Kỹ năng (không bắt buộc)"
          description="Ví dụ: verb_tense, vocabulary, inference."
          error={e?.skillTag?.message}
        >
          <Input
            autoComplete="off"
            {...register(`questions.${index}.skillTag`)}
          />
        </FormField>
      </div>
      <FormField
        id={id('explanation')}
        label="Giải thích tiếng Việt (không bắt buộc)"
        error={e?.explanationVi?.message}
      >
        <Textarea rows={3} {...register(`questions.${index}.explanationVi`)} />
      </FormField>
    </fieldset>
  )
}
