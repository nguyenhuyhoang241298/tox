import { z } from 'zod'
import {
  ACCENTS,
  type ExamGroup,
  GENDERS,
  type GroupInput,
  OPTION_LETTERS,
  type OptionLetter,
  SET_TYPE_LABELS,
} from '@/entities/exam'

/**
 * Giá trị form nhóm câu Part 1–4 và chuyển đổi qua lại với API. Ràng buộc khớp backend
 * (`examContentModel.ts`, `validation/listeningRules.ts`) để báo lỗi ngay trong form. Phần `questions` cùng dạng
 * với form Part 5–7 (thêm vài cờ của câu nghe) để dùng chung ô nhập câu hỏi.
 */
export const LISTENING_PARTS = [1, 2, 3, 4] as const
export type ListeningPart = (typeof LISTENING_PARTS)[number]

export const isListeningPart = (part: number): part is ListeningPart =>
  (LISTENING_PARTS as readonly number[]).includes(part)

const SHAPE = {
  photo: { part: 1, questions: 1, roles: ['N'], genders: [''] },
  question_response: {
    part: 2,
    questions: 1,
    roles: ['Q', 'R'],
    genders: ['', ''],
  },
  conversation: {
    part: 3,
    questions: 3,
    roles: ['M', 'W'],
    genders: ['M', 'W'],
  },
  conversation_three_speakers: {
    part: 3,
    questions: 3,
    roles: ['M', 'W', 'M2'],
    genders: ['M', 'W', 'M'],
  },
  talk: { part: 4, questions: 3, roles: ['N'], genders: [''] },
} as const
export type ListeningSetType = keyof typeof SHAPE
export const LISTENING_SET_TYPES = Object.keys(SHAPE) as ListeningSetType[]

export const speakerCount = (setType: ListeningSetType) =>
  SHAPE[setType].roles.length

/** Part 2 có 3 phản hồi A–C, các Part nghe khác 4 lựa chọn. */
export const optionLettersFor = (part: ListeningPart): OptionLetter[] =>
  part === 2 ? ['A', 'B', 'C'] : [...OPTION_LETTERS]

export const GRAPHIC_TYPES = {
  table: 'Bảng',
  chart: 'Biểu đồ',
  map: 'Bản đồ',
  schedule: 'Lịch',
  floor_plan: 'Sơ đồ tầng',
  form: 'Biểu mẫu',
  other: 'Khác',
} as const
export const IMAGE_SOURCES = {
  own: 'Tự chụp hoặc tự vẽ',
  stock: 'Kho ảnh có giấy phép',
  ai: 'Ảnh tạo bằng AI',
} as const

const oneOf = (values: readonly string[], message: string) =>
  z.string().refine((value) => values.includes(value), message)

const max = (n: number) => z.string().trim().max(n, `Tối đa ${n} ký tự.`)

const speakerSchema = z.object({
  role: z.string().trim().min(1, 'Nhập mã vai.').max(8, 'Tối đa 8 ký tự.'),
  gender: oneOf(GENDERS, 'Chọn giới tính.'),
  accent: oneOf(ACCENTS, 'Chọn giọng.'),
})

const turnSchema = z.object({
  speaker: z.string(),
  text: z
    .string()
    .trim()
    .min(1, 'Nhập lời thoại.')
    .max(2000, 'Tối đa 2000 ký tự.'),
})

const questionSchema = z.object({
  stem: max(2000),
  options: z.object({ A: max(500), B: max(500), C: max(500), D: max(500) }),
  answer: z.string(),
  difficulty: z.enum(['', 'easy', 'medium', 'hard']),
  skillTag: max(60),
  explanationVi: max(4000),
  sourceIndex: z.number().int().nullable(),
  isGraphic: z.boolean(),
  implicationQuote: max(500),
  isIndirect: z.boolean(),
})

/** Chuẩn hóa để so câu trích như backend (`textMatch.ts`): gộp khoảng trắng, nháy cong → thẳng. */
export function normalizeQuote(text: string): string {
  return text
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export const listeningFormSchema = z
  .object({
    part: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    setType: z.enum(LISTENING_SET_TYPES as [ListeningSetType]),
    topic: max(200),
    talkType: max(60),
    intro: max(500),
    speakers: z.array(speakerSchema),
    script: z.array(turnSchema),
    image: z.object({
      url: max(2000),
      source: z.enum(['own', 'stock', 'ai']),
      license: max(200),
      altText: max(500),
    }),
    hasGraphic: z.boolean(),
    graphic: z.object({
      type: z.enum(Object.keys(GRAPHIC_TYPES) as [keyof typeof GRAPHIC_TYPES]),
      title: max(200),
      text: max(4000),
    }),
    questions: z.array(questionSchema),
  })
  .superRefine((values, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })
    const shape = SHAPE[values.setType]
    const label = SET_TYPE_LABELS[values.setType]
    if (shape.part !== values.part) {
      issue(['setType'], `${label} không thuộc Part ${values.part}.`)
      return
    }
    if (values.questions.length !== shape.questions) {
      issue(['questions'], `${label} cần đúng ${shape.questions} câu hỏi.`)
    }
    if (values.speakers.length !== shape.roles.length) {
      issue(['speakers'], `${label} cần đúng ${shape.roles.length} người nói.`)
    }
    const roles = values.speakers.map((s) => s.role.trim())
    // Mã vai chỉ hiện và chỉ có nghĩa ở Part 3–4 (gán lượt thoại)
    if (values.part >= 3) {
      roles.forEach((role, index) => {
        if (role && roles.indexOf(role) !== index) {
          issue(['speakers', index, 'role'], 'Mã vai bị trùng.')
        }
      })
    }

    const letters = optionLettersFor(values.part)
    values.questions.forEach((question, index) => {
      const at = (...rest: (string | number)[]) => ['questions', index, ...rest]
      for (const letter of letters) {
        if (!question.options[letter].trim()) {
          issue(at('options', letter), 'Nhập lựa chọn.')
        }
      }
      if (!(letters as string[]).includes(question.answer)) {
        issue(at('answer'), 'Chọn đáp án đúng.')
      }
      if (values.part > 1 && !question.stem.trim()) {
        issue(
          at('stem'),
          values.part === 2 ? 'Nhập câu hỏi hoặc câu nói.' : 'Nhập câu hỏi.',
        )
      }
      if (values.part < 3) return
      if (question.isGraphic && !values.hasGraphic) {
        issue(
          at('isGraphic'),
          'Câu đồ họa cần nhóm có đồ họa. Bật “Có đồ họa” ở phần Đồ họa.',
        )
      }
      const quote = normalizeQuote(question.implicationQuote)
      if (
        quote &&
        !values.script.some((turn) => normalizeQuote(turn.text).includes(quote))
      ) {
        issue(
          at('implicationQuote'),
          'Câu trích phải có nguyên văn trong một lượt thoại.',
        )
      }
    })

    if (values.setType === 'question_response') {
      const [asker, responder] = values.speakers
      if (
        asker &&
        responder &&
        asker.gender &&
        asker.accent &&
        asker.gender === responder.gender &&
        asker.accent === responder.accent
      ) {
        issue(
          ['speakers', 1, 'accent'],
          'Người đáp cần khác người hỏi về giới tính hoặc giọng.',
        )
      }
    }

    if (values.part === 1) {
      const { url, altText } = values.image
      if (url.trim() || altText.trim()) {
        if (!/^https?:\/\/\S+$/.test(url.trim())) {
          issue(
            ['image', 'url'],
            'Nhập địa chỉ ảnh bắt đầu bằng https:// hoặc http://.',
          )
        }
        if (!altText.trim()) {
          issue(['image', 'altText'], 'Mô tả ảnh cho người không xem được ảnh.')
        }
      }
    }

    if (values.part >= 3) {
      if (values.script.length === 0) {
        issue(['script'], 'Thêm ít nhất 1 lượt thoại.')
      }
      values.script.forEach((turn, index) => {
        if (!roles.includes(turn.speaker.trim())) {
          issue(
            ['script', index, 'speaker'],
            'Chọn người nói có trong danh sách người nói.',
          )
        }
      })
      if (values.hasGraphic && !values.graphic.text.trim()) {
        issue(['graphic', 'text'], 'Nhập nội dung đồ họa.')
      }
    }
  })

export type ListeningFormValues = z.input<typeof listeningFormSchema>
export type ListeningQuestionValues = ListeningFormValues['questions'][number]
export type SpeakerValues = ListeningFormValues['speakers'][number]
export type TurnValues = ListeningFormValues['script'][number]

export const emptyListeningQuestion = (): ListeningQuestionValues => ({
  stem: '',
  options: { A: '', B: '', C: '', D: '' },
  answer: '',
  difficulty: '',
  skillTag: '',
  explanationVi: '',
  sourceIndex: null,
  isGraphic: false,
  implicationQuote: '',
  isIndirect: false,
})

/** Người nói thứ `index` mặc định của loại nhóm (mã vai và giới tính gợi ý, giọng để người soạn chọn). */
export function defaultSpeaker(
  setType: ListeningSetType,
  index: number,
): SpeakerValues {
  const shape = SHAPE[setType]
  return {
    role: shape.roles[index] ?? `S${index + 1}`,
    gender: shape.genders[index] ?? '',
    accent: '',
  }
}

export const emptyTurn = (speaker = ''): TurnValues => ({ speaker, text: '' })

const DEFAULT_SET_TYPE: Record<ListeningPart, ListeningSetType> = {
  1: 'photo',
  2: 'question_response',
  3: 'conversation',
  4: 'talk',
}
const defaultSetType = (part: ListeningPart) => DEFAULT_SET_TYPE[part]

const emptyImage = () => ({
  url: '',
  source: 'own' as const,
  license: '',
  altText: '',
})
const emptyGraphic = () => ({ type: 'table' as const, title: '', text: '' })

export function emptyListeningValues(
  part: ListeningPart,
  setType?: string,
): ListeningFormValues {
  const type =
    setType && setType in SHAPE
      ? (setType as ListeningSetType)
      : defaultSetType(part)
  const shape = SHAPE[type]
  const speakers = shape.roles.map((_, i) => defaultSpeaker(type, i))
  return {
    part,
    setType: type,
    topic: '',
    talkType: '',
    intro: '',
    speakers,
    script: part >= 3 ? speakers.map((s) => emptyTurn(s.role)) : [],
    image: emptyImage(),
    hasGraphic: false,
    graphic: emptyGraphic(),
    questions: Array.from({ length: shape.questions }, emptyListeningQuestion),
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i)
const record = (value: unknown) =>
  (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
const choice = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  or: T,
) => (allowed.includes(value as T) ? (value as T) : or)

function speakerValues(value: unknown): SpeakerValues {
  const s = record(value)
  return { role: text(s.role), gender: text(s.gender), accent: text(s.accent) }
}

/** Nhóm nghe từ API → giá trị form. */
export function listeningGroupToValues(group: ExamGroup): ListeningFormValues {
  const content = group.content
  const part = group.part as ListeningPart
  // Loại nhóm lạ hoặc không thuộc Part này: dùng loại mặc định để form vẫn sửa được
  const setType =
    group.setType in SHAPE &&
    SHAPE[group.setType as ListeningSetType].part === part
      ? (group.setType as ListeningSetType)
      : defaultSetType(part)
  const stored =
    setType === 'photo'
      ? content.speaker
        ? [speakerValues(content.speaker)]
        : []
      : Array.isArray(content.speakers)
        ? content.speakers.map(speakerValues)
        : []
  // Thiếu người nói thì thêm người mặc định; thừa thì giữ để người soạn tự chọn người bỏ
  const speakers = [
    ...stored,
    ...range(stored.length, speakerCount(setType)).map((i) =>
      defaultSpeaker(setType, i),
    ),
  ]
  const image = record(content.image)
  const graphic = record(content.graphic)
  return {
    part,
    setType,
    topic: text(content.topic),
    talkType: text(content.talkType),
    intro: text(content.intro),
    speakers,
    script: Array.isArray(content.script)
      ? content.script.map((t) => {
          const turn = record(t)
          return { speaker: text(turn.speaker), text: text(turn.text) }
        })
      : [],
    image: {
      url: text(image.url),
      source: choice(image.source, ['own', 'stock', 'ai'] as const, 'own'),
      license: text(image.license),
      altText: text(image.altText),
    },
    hasGraphic: !!content.graphic,
    graphic: content.graphic
      ? {
          type: choice(
            graphic.type,
            Object.keys(GRAPHIC_TYPES) as (keyof typeof GRAPHIC_TYPES)[],
            'other',
          ),
          title: text(graphic.title),
          text: text(graphic.text),
        }
      : emptyGraphic(),
    questions: group.questions.map((question, index) => {
      const extras = question.extras ?? {}
      return {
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
        isGraphic: extras.isGraphic === true,
        implicationQuote: text(extras.implicationQuote),
        isIndirect: extras.isIndirect === true,
      }
    }),
  }
}

const MANAGED_KEYS = [
  'speaker',
  'speakers',
  'script',
  'image',
  'graphic',
  'topic',
  'talkType',
  'intro',
]
const MANAGED_EXTRAS = ['isGraphic', 'implicationQuote', 'isIndirect']

/** Bỏ các khóa chuỗi rỗng (trường không bắt buộc để trống). */
function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== ''),
  ) as T
}

/**
 * Giá trị form (đã qua schema) → body API. Truyền nhóm gốc khi sửa để giữ các khóa form không quản lý
 * (nguồn gốc nội dung, `extras.evidence`…).
 */
export function listeningValuesToGroupInput(
  values: z.output<typeof listeningFormSchema>,
  original?: ExamGroup,
): GroupInput {
  const content: Record<string, unknown> = Object.fromEntries(
    Object.entries(original?.content ?? {}).filter(
      ([key]) => !MANAGED_KEYS.includes(key),
    ),
  )
  const speakers = values.speakers.map((s) => ({ ...s }))
  if (values.setType === 'photo') {
    content.speaker = speakers[0]
    if (values.image.url) content.image = compact({ ...values.image })
  } else {
    content.speakers = speakers
  }
  if (values.part >= 3) {
    if (values.topic) content.topic = values.topic
    content.script = values.script.map((turn) => ({ ...turn }))
    if (values.hasGraphic) content.graphic = compact({ ...values.graphic })
  }
  if (values.part === 4) {
    if (values.talkType) content.talkType = values.talkType
    if (values.intro) content.intro = values.intro
  }
  const letters = optionLettersFor(values.part)
  return {
    part: values.part,
    setType: values.setType,
    content,
    questions: values.questions.map((question) => {
      const kept = Object.fromEntries(
        Object.entries(
          (question.sourceIndex === null
            ? null
            : original?.questions[question.sourceIndex]?.extras) ?? {},
        ).filter(([key]) => !MANAGED_EXTRAS.includes(key)),
      )
      const extras: Record<string, unknown> = { ...kept }
      if (values.part === 2) extras.isIndirect = question.isIndirect
      if (values.part >= 3) {
        if (question.isGraphic) extras.isGraphic = true
        if (question.implicationQuote)
          extras.implicationQuote = question.implicationQuote
      }
      return {
        stem: values.part === 1 ? '' : question.stem,
        options: Object.fromEntries(
          letters.map((letter) => [letter, question.options[letter]]),
        ),
        answer: question.answer as OptionLetter,
        difficulty: question.difficulty || null,
        skillTag: question.skillTag || null,
        explanationVi: question.explanationVi || null,
        extras: Object.keys(extras).length > 0 ? extras : null,
      }
    }),
  }
}
