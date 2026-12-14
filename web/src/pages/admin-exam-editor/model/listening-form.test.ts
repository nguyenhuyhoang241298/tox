import type { ExamGroup } from '@/entities/exam'
import {
  emptyListeningValues,
  type ListeningFormValues,
  listeningFormSchema,
  listeningGroupToValues,
  listeningValuesToGroupInput,
} from './listening-form'

const question = (stem: string, extras: Record<string, unknown> | null) => ({
  id: crypto.randomUUID(),
  position: 0,
  number: 32,
  stem,
  options: { A: 'At a bank', B: 'At a hotel', C: 'At a store', D: 'At a gym' },
  answer: 'B',
  difficulty: null,
  skillTag: null,
  explanationVi: null,
  extras,
})

const p3Group: ExamGroup = {
  id: 'g3',
  part: 3,
  setType: 'conversation',
  position: 0,
  content: {
    topic: 'hotel booking',
    speakers: [
      { role: 'M', gender: 'M', accent: 'Am' },
      { role: 'W', gender: 'W', accent: 'Br' },
    ],
    script: [
      { speaker: 'M', text: 'I would like to book a room.' },
      { speaker: 'W', text: "We're fully booked, I'm afraid." },
    ],
    graphic: { type: 'table', text: 'Room | Price' },
    provenance: { createdBy: 'human' },
  },
  questions: [
    question('Where are the speakers?', { evidence: ['0'] }),
    question('What does the woman mean?', {
      implicationQuote: 'We’re fully booked',
    }),
    question('Look at the graphic. Which room?', { isGraphic: true }),
  ],
}

const parse = (values: ListeningFormValues) =>
  listeningFormSchema.safeParse(values)
const messages = (values: ListeningFormValues) => {
  const result = parse(values)
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((i) => [i.path.join('.'), i.message]),
      )
}

test('nhóm Part 3 → form → body API giữ nguyên nội dung, nguồn gốc và extras khác', () => {
  const values = listeningGroupToValues(p3Group)
  expect(values.hasGraphic).toBe(true)
  expect(values.questions[1]?.implicationQuote).toBe('We’re fully booked')
  const parsed = listeningFormSchema.parse(values)
  const input = listeningValuesToGroupInput(parsed, p3Group)
  expect(input.content).toEqual(p3Group.content)
  expect(input.questions.map((q) => q.extras)).toEqual([
    { evidence: ['0'] },
    { implicationQuote: 'We’re fully booked' },
    { isGraphic: true },
  ])
})

test('bỏ cờ đồ họa và câu trích: xóa khỏi extras, giữ khóa khác', () => {
  const values = listeningGroupToValues(p3Group)
  values.hasGraphic = false
  values.questions[2]!.isGraphic = false
  values.questions[1]!.implicationQuote = ''
  const input = listeningValuesToGroupInput(
    listeningFormSchema.parse(values),
    p3Group,
  )
  expect(input.content.graphic).toBeUndefined()
  expect(input.questions.map((q) => q.extras)).toEqual([
    { evidence: ['0'] },
    null,
    null,
  ])
})

test('câu đồ họa khi nhóm không có đồ họa và câu trích không có trong kịch bản báo lỗi', () => {
  const values = listeningGroupToValues(p3Group)
  values.hasGraphic = false
  values.questions[1]!.implicationQuote = 'fully reserved'
  expect(messages(values)).toMatchObject({
    'questions.2.isGraphic': expect.stringContaining('Có đồ họa'),
    'questions.1.implicationQuote':
      'Câu trích phải có nguyên văn trong một lượt thoại.',
  })
})

test('lượt thoại gán vai không có trong danh sách người nói báo lỗi', () => {
  const values = listeningGroupToValues(p3Group)
  values.speakers[1]!.role = 'W1'
  expect(messages(values)).toMatchObject({
    'script.1.speaker': 'Chọn người nói có trong danh sách người nói.',
  })
})

test('Part 2: người hỏi và người đáp cùng giọng báo lỗi, chỉ gửi A–C và luôn ghi isIndirect', () => {
  const values = emptyListeningValues(2)
  values.speakers = [
    { role: 'Q', gender: 'W', accent: 'Am' },
    { role: 'R', gender: 'W', accent: 'Am' },
  ]
  values.questions[0] = {
    ...values.questions[0]!,
    stem: 'When does the meeting start?',
    options: { A: 'At ten.', B: 'In room 3.', C: 'Yes, I did.', D: '' },
    answer: 'A',
  }
  expect(messages(values)).toEqual({
    'speakers.1.accent':
      'Người đáp cần khác người hỏi về giới tính hoặc giọng.',
  })
  values.speakers[1]!.accent = 'Au'
  const input = listeningValuesToGroupInput(listeningFormSchema.parse(values))
  expect(input.content).toEqual({ speakers: values.speakers })
  expect(input.questions[0]).toMatchObject({
    options: { A: 'At ten.', B: 'In room 3.', C: 'Yes, I did.' },
    extras: { isIndirect: false },
  })
  expect(input.questions[0]?.options).not.toHaveProperty('D')
})

test('Part 1: không cần câu hỏi, ảnh để trống được nhưng điền dở thì báo lỗi', () => {
  const values = emptyListeningValues(1)
  values.speakers[0] = { role: 'N', gender: 'M', accent: 'Cn' }
  values.questions[0] = {
    ...values.questions[0]!,
    options: {
      A: 'He is reading a book.',
      B: 'He is opening a door.',
      C: 'He is drinking coffee.',
      D: 'He is typing a letter.',
    },
    answer: 'A',
  }
  expect(parse(values).success).toBe(true)
  values.image.altText = 'Người đàn ông đọc sách'
  expect(messages(values)).toEqual({
    'image.url': 'Nhập địa chỉ ảnh bắt đầu bằng https:// hoặc http://.',
  })
  values.image.url = 'https://example.com/p1.jpg'
  const input = listeningValuesToGroupInput(listeningFormSchema.parse(values))
  expect(input.content).toEqual({
    speaker: { role: 'N', gender: 'M', accent: 'Cn' },
    image: {
      url: 'https://example.com/p1.jpg',
      source: 'own',
      altText: 'Người đàn ông đọc sách',
    },
  })
  expect(input.questions[0]?.stem).toBe('')
})

test('form trống Part 3, 3 người và Part 4 có đúng số người nói, lượt thoại và câu hỏi', () => {
  const p3 = emptyListeningValues(3, 'conversation_three_speakers')
  expect(p3.speakers.map((s) => s.role)).toEqual(['M', 'W', 'M2'])
  expect(p3.script.map((t) => t.speaker)).toEqual(['M', 'W', 'M2'])
  expect(p3.questions).toHaveLength(3)
  const p4 = emptyListeningValues(4)
  expect(p4.setType).toBe('talk')
  expect(p4.speakers).toHaveLength(1)
  expect(messages(p4)).toMatchObject({
    'speakers.0.accent': 'Chọn giọng.',
    'questions.0.stem': 'Nhập câu hỏi.',
    'questions.0.answer': 'Chọn đáp án đúng.',
  })
})

test('Part 1 sửa lại giữ ảnh và người đọc; nhóm sai loại dùng loại mặc định của Part', () => {
  const photo: ExamGroup = {
    id: 'g1',
    part: 1,
    setType: 'photo',
    position: 0,
    content: {
      speaker: { role: 'N', gender: 'W', accent: 'Br' },
      image: {
        url: 'https://x.test/a.jpg',
        source: 'stock',
        license: 'CC0',
        altText: 'Hai người',
      },
    },
    questions: [
      {
        ...question('', null),
        options: { A: 'a b c d e', B: 'b', C: 'c', D: 'd' },
        answer: 'A',
      },
    ],
  }
  const input = listeningValuesToGroupInput(
    listeningFormSchema.parse(listeningGroupToValues(photo)),
    photo,
  )
  expect(input.content).toEqual(photo.content)
  expect(listeningGroupToValues({ ...photo, part: 3 }).setType).toBe(
    'conversation',
  )
})
