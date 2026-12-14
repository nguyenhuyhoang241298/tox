import type { ExamGroup } from '@/entities/exam'
import {
  emptyGroupValues,
  groupFormSchema,
  groupToValues,
  valuesToGroupInput,
} from './group-form'

const q = (stem: string, answer = 'B') => ({
  id: crypto.randomUUID(),
  position: 0,
  number: 101,
  stem,
  options: { A: 'run', B: 'runs', C: 'ran', D: 'running' },
  answer,
  difficulty: 'medium' as const,
  skillTag: 'verb_tense',
  explanationVi: 'Chủ ngữ số ít',
  extras: { trapTypes: ['tense'] },
})

const p7Group: ExamGroup = {
  id: 'g7',
  part: 7,
  setType: 'multiple_passages',
  position: 3,
  content: {
    passages: [
      { kind: 'email', title: 'Re: order', text: 'Dear Ms. Lee…' },
      { kind: 'invoice', text: 'Item 1…' },
    ],
    provenance: { createdBy: 'human' },
  },
  questions: [1, 2, 3, 4, 5].map((n) => q(`Question ${n}?`)),
}

test('nhóm Part 7 → giá trị form → body API giữ nguyên nội dung, nguồn gốc và extras', () => {
  const values = groupToValues(p7Group)
  expect(values.passages).toHaveLength(2)
  expect(values.passages[1]).toEqual({
    kind: 'invoice',
    title: '',
    text: 'Item 1…',
  })
  const input = valuesToGroupInput(groupFormSchema.parse(values), p7Group)
  expect(input).toEqual({
    part: 7,
    setType: 'multiple_passages',
    content: {
      provenance: { createdBy: 'human' },
      passages: [
        { kind: 'email', title: 'Re: order', text: 'Dear Ms. Lee…' },
        { kind: 'invoice', text: 'Item 1…' },
      ],
    },
    questions: p7Group.questions.map((question) => ({
      stem: question.stem,
      options: question.options,
      answer: 'B',
      difficulty: 'medium',
      skillTag: 'verb_tense',
      explanationVi: 'Chủ ngữ số ít',
      extras: { trapTypes: ['tense'] },
    })),
  })
})

test('ô để trống thành null, Part 5 không có văn bản', () => {
  const values = emptyGroupValues(5)
  values.questions[0] = {
    ...values.questions[0]!,
    stem: 'The manager _____ every report.',
    options: { A: 'read', B: 'reads', C: 'reading', D: 'to read' },
    answer: 'B',
  }
  const input = valuesToGroupInput(groupFormSchema.parse(values))
  expect(input).toEqual({
    part: 5,
    setType: 'incomplete_sentence',
    content: {},
    questions: [
      {
        stem: 'The manager _____ every report.',
        options: { A: 'read', B: 'reads', C: 'reading', D: 'to read' },
        answer: 'B',
        difficulty: null,
        skillTag: null,
        explanationVi: null,
        extras: null,
      },
    ],
  })
})

test('nhóm trống theo Part có đúng số câu và số văn bản', () => {
  expect(emptyGroupValues(5).questions).toHaveLength(1)
  expect(emptyGroupValues(6).questions).toHaveLength(4)
  expect(emptyGroupValues(6).passages).toHaveLength(1)
  expect(emptyGroupValues(7).setType).toBe('single_passage')
  expect(emptyGroupValues(7).questions).toHaveLength(2)
  expect(emptyGroupValues(7, 'multiple_passages').passages).toHaveLength(2)
  expect(emptyGroupValues(7, 'multiple_passages').questions).toHaveLength(5)
})

function filled(part: 5 | 6 | 7, setType?: string) {
  const values = emptyGroupValues(part, setType)
  values.passages = values.passages.map(() => ({
    kind: 'notice',
    title: '',
    text: 'A {{1}} b {{2}} c {{3}} d {{4}}.',
  }))
  values.questions = values.questions.map((question) => ({
    ...question,
    stem: 'What is it?',
    options: { A: 'a1', B: 'b1', C: 'c1', D: 'd1' },
    answer: 'A',
  }))
  return values
}

const messages = (result: ReturnType<typeof groupFormSchema.safeParse>) =>
  result.success ? [] : result.error.issues.map((i) => i.message)

test('Part 6 thiếu chỗ trống {{n}} thì báo lỗi ở văn bản', () => {
  const values = filled(6)
  values.passages[0]!.text = 'A {{1}} b {{2}} c {{4}}.'
  const result = groupFormSchema.safeParse(values)
  expect(result.success).toBe(false)
  expect(result.error?.issues[0]?.path).toEqual(['passages', 0, 'text'])
  expect(messages(result)[0]).toMatch(
    /\{\{1\}\}, \{\{2\}\}, \{\{3\}\}, \{\{4\}\}/,
  )
  expect(groupFormSchema.safeParse(filled(6)).success).toBe(true)
})

test('Part 7: bộ đôi cần 5 câu và 2–3 văn bản; bộ đơn 2–4 câu và 1 văn bản', () => {
  const multiple = filled(7, 'multiple_passages')
  multiple.questions.pop()
  expect(messages(groupFormSchema.safeParse(multiple))).toContain(
    'Bộ 2–3 văn bản cần đúng 5 câu hỏi.',
  )
  const single = filled(7)
  single.passages.push({ kind: 'memo', title: '', text: 'x' })
  expect(messages(groupFormSchema.safeParse(single))).toContain(
    'Bộ 1 văn bản chỉ có 1 văn bản.',
  )
  expect(groupFormSchema.safeParse(filled(7)).success).toBe(true)
})

test('lựa chọn trống và câu hỏi Part 5 trống thì báo lỗi đúng ô', () => {
  const values = filled(5)
  values.questions[0]!.options.C = '  '
  values.questions[0]!.stem = ''
  const result = groupFormSchema.safeParse(values)
  const paths = result.error?.issues.map((i) => i.path.join('.'))
  expect(paths).toContain('questions.0.options.C')
  expect(paths).toContain('questions.0.stem')
})

test('Part 6 cho phép câu hỏi để trống (chỗ trống điền từ)', () => {
  const values = filled(6)
  values.questions = values.questions.map((question) => ({
    ...question,
    stem: '',
  }))
  expect(groupFormSchema.safeParse(values).success).toBe(true)
})

test('bỏ một câu ở giữa: extras vẫn đi theo đúng câu gốc', () => {
  const group: ExamGroup = {
    ...p7Group,
    setType: 'single_passage',
    content: { passages: [{ kind: 'email', text: 'Body' }] },
    questions: [1, 2, 3].map((n) => ({
      ...q(`Q${n}?`),
      extras: { evidence: [`e${n}`] },
    })),
  }
  const values = groupToValues(group)
  values.questions.splice(1, 1)
  const input = valuesToGroupInput(groupFormSchema.parse(values), group)
  expect(input.questions.map((x) => x.extras)).toEqual([
    { evidence: ['e1'] },
    { evidence: ['e3'] },
  ])
})
