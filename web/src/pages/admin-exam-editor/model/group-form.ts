import { z } from 'zod'
import {
  type ExamGroup,
  type GroupInput,
  OPTION_LETTERS,
  type OptionLetter,
  SET_TYPE_LABELS,
} from '@/entities/exam'

/**
 * Giá trị form nhóm câu Part 5–7 và chuyển đổi qua lại với API. Một dạng chung cho mọi Part
 * (Part 5 không có văn bản, Part 6 một văn bản, Part 7 một đến ba) để react-hook-form dùng `useFieldArray`.
 * Ràng buộc cấu trúc ở đây khớp validator backend (`readingRules`, blueprint) để báo lỗi ngay trong form.
 */
export const EDITABLE_PARTS = [5, 6, 7] as const
export type EditablePart = (typeof EDITABLE_PARTS)[number]

export const DIFFICULTY_LABELS = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
} as const

const optionText = z
  .string()
  .trim()
  .min(1, 'Nhập lựa chọn.')
  .max(500, 'Tối đa 500 ký tự.')

const questionSchema = z.object({
  stem: z.string().trim().max(2000, 'Tối đa 2000 ký tự.'),
  options: z.object({
    A: optionText,
    B: optionText,
    C: optionText,
    D: optionText,
  }),
  // Chuỗi + refine (không dùng enum) để lỗi này không chặn các kiểm tra cấp nhóm (chỗ trống Part 6, số câu…)
  answer: z
    .string()
    .refine(
      (value) => (OPTION_LETTERS as readonly string[]).includes(value),
      'Chọn đáp án đúng.',
    ),
  difficulty: z.enum(['', 'easy', 'medium', 'hard']),
  skillTag: z.string().trim().max(60, 'Tối đa 60 ký tự.'),
  explanationVi: z.string().trim().max(4000, 'Tối đa 4000 ký tự.'),
  /** Vị trí câu này trong nhóm gốc (null: câu mới), để giữ `extras` đúng câu khi bỏ câu ở giữa. */
  sourceIndex: z.number().int().nullable(),
})

const passageSchema = z.object({
  kind: z
    .string()
    .trim()
    .min(1, 'Nhập loại văn bản.')
    .max(60, 'Tối đa 60 ký tự.'),
  title: z.string().trim().max(200, 'Tối đa 200 ký tự.'),
  text: z
    .string()
    .trim()
    .min(1, 'Nhập nội dung văn bản.')
    .max(8000, 'Tối đa 8000 ký tự.'),
})

/** Số câu và số văn bản cho từng loại nhóm đọc. */
const SHAPE = {
  incomplete_sentence: {
    part: 5,
    questions: [1, 1],
    passages: [0, 0],
    stem: true,
  },
  text_completion: {
    part: 6,
    questions: [4, 4],
    passages: [1, 1],
    stem: false,
  },
  single_passage: { part: 7, questions: [2, 4], passages: [1, 1], stem: true },
  multiple_passages: {
    part: 7,
    questions: [5, 5],
    passages: [2, 3],
    stem: true,
  },
} as const
export type ReadingSetType = keyof typeof SHAPE
export const READING_SET_TYPES = Object.keys(SHAPE) as ReadingSetType[]

export function setTypeLimits(setType: ReadingSetType) {
  return SHAPE[setType]
}

const blanks = (text: string) =>
  [...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1]).join(',')

const range = ([min, max]: readonly [number, number]) =>
  min === max ? `${min}` : `${min}–${max}`

export const groupFormSchema = z
  .object({
    part: z.union([z.literal(5), z.literal(6), z.literal(7)]),
    setType: z.enum(READING_SET_TYPES as [ReadingSetType, ...ReadingSetType[]]),
    passages: z.array(passageSchema),
    questions: z.array(questionSchema),
  })
  .superRefine((values, ctx) => {
    const shape = SHAPE[values.setType]
    const label = SET_TYPE_LABELS[values.setType]
    if (shape.part !== values.part) {
      ctx.addIssue({
        code: 'custom',
        path: ['setType'],
        message: `${label} không thuộc Part ${values.part}.`,
      })
      return
    }
    const [minQ, maxQ] = shape.questions
    if (values.questions.length < minQ || values.questions.length > maxQ) {
      ctx.addIssue({
        code: 'custom',
        path: ['questions'],
        message:
          minQ === maxQ
            ? `${label} cần đúng ${minQ} câu hỏi.`
            : `${label} cần ${minQ}–${maxQ} câu hỏi.`,
      })
    }
    const [minP, maxP] = shape.passages
    if (values.passages.length < minP || values.passages.length > maxP) {
      ctx.addIssue({
        code: 'custom',
        path: ['passages'],
        message:
          maxP === 1
            ? `${label} chỉ có 1 văn bản.`
            : `${label} cần ${range(shape.passages)} văn bản.`,
      })
    }
    if (values.setType === 'text_completion') {
      const text = values.passages[0]?.text ?? ''
      if (text && blanks(text) !== '1,2,3,4') {
        ctx.addIssue({
          code: 'custom',
          path: ['passages', 0, 'text'],
          message:
            'Đánh dấu đúng 4 chỗ trống {{1}}, {{2}}, {{3}}, {{4}} theo thứ tự trong văn bản.',
        })
      }
    }
    if (shape.stem) {
      values.questions.forEach((question, index) => {
        if (!question.stem) {
          ctx.addIssue({
            code: 'custom',
            path: ['questions', index, 'stem'],
            message: 'Nhập câu hỏi.',
          })
        }
      })
    }
  })

export type GroupFormValues = z.input<typeof groupFormSchema>
export type QuestionValues = GroupFormValues['questions'][number]
export type PassageValues = GroupFormValues['passages'][number]

export function emptyQuestion(): QuestionValues {
  return {
    stem: '',
    options: { A: '', B: '', C: '', D: '' },
    // Chưa chọn đáp án: form báo "Chọn đáp án đúng." khi lưu
    answer: '',
    difficulty: '',
    skillTag: '',
    explanationVi: '',
    sourceIndex: null,
  }
}

export const emptyPassage = (): PassageValues => ({
  kind: '',
  title: '',
  text: '',
})

const defaultSetType = (part: EditablePart): ReadingSetType =>
  part === 5
    ? 'incomplete_sentence'
    : part === 6
      ? 'text_completion'
      : 'single_passage'

/** Form trống cho một nhóm mới: đủ số câu và số văn bản tối thiểu của loại nhóm. */
export function emptyGroupValues(
  part: EditablePart,
  setType?: string,
): GroupFormValues {
  const type =
    setType && setType in SHAPE
      ? (setType as ReadingSetType)
      : defaultSetType(part)
  const shape = SHAPE[type]
  return {
    part,
    setType: type,
    passages: Array.from({ length: shape.passages[0] }, emptyPassage),
    questions: Array.from({ length: shape.questions[0] }, emptyQuestion),
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Nhóm đọc từ API → giá trị form. */
export function groupToValues(group: ExamGroup): GroupFormValues {
  const content = group.content
  const passages: unknown[] = Array.isArray(content.passages)
    ? content.passages
    : content.passage
      ? [content.passage]
      : []
  return {
    part: group.part as EditablePart,
    setType: group.setType as ReadingSetType,
    passages: passages.map((p) => {
      const passage = (p ?? {}) as Record<string, unknown>
      return {
        kind: text(passage.kind),
        title: text(passage.title),
        text: text(passage.text),
      }
    }),
    questions: group.questions.map((question, index) => ({
      stem: question.stem,
      options: {
        A: question.options.A ?? '',
        B: question.options.B ?? '',
        C: question.options.C ?? '',
        D: question.options.D ?? '',
      },
      answer: question.answer,
      difficulty: question.difficulty ?? '',
      skillTag: question.skillTag ?? '',
      explanationVi: question.explanationVi ?? '',
      sourceIndex: index,
    })),
  }
}

const orNull = (value: string) => value || null

/**
 * Giá trị form (đã qua schema) → body API. Truyền nhóm gốc khi sửa để giữ các trường form chưa có
 * (nguồn gốc nội dung, `extras` của từng câu theo thứ tự).
 */
export function valuesToGroupInput(
  values: z.output<typeof groupFormSchema>,
  original?: ExamGroup,
): GroupInput {
  const { passage: _p, passages: _ps, ...keep } = original?.content ?? {}
  const passages = values.passages.map(({ title, ...rest }) =>
    title ? { ...rest, title } : rest,
  )
  const content: Record<string, unknown> = { ...keep }
  if (values.setType === 'text_completion') content.passage = passages[0]
  else if (values.part === 7) content.passages = passages
  return {
    part: values.part,
    setType: values.setType,
    content,
    questions: values.questions.map((question) => ({
      stem: question.stem,
      options: question.options,
      answer: question.answer as OptionLetter,
      difficulty: question.difficulty || null,
      skillTag: orNull(question.skillTag),
      explanationVi: orNull(question.explanationVi),
      extras:
        question.sourceIndex === null
          ? null
          : (original?.questions[question.sourceIndex]?.extras ?? null),
    })),
  }
}
