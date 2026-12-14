import type { ExamGroup } from '@/entities/exam'
import { groupSummary, questionRange } from './question-range'

const group = (over: Partial<ExamGroup>): ExamGroup => ({
  id: 'g',
  part: 5,
  setType: 'incomplete_sentence',
  position: 0,
  content: {},
  questions: [],
  ...over,
})
const question = (number: number | null, stem = '') => ({
  id: crypto.randomUUID(),
  position: 0,
  number,
  stem,
  options: {},
  answer: 'A',
  difficulty: null,
  skillTag: null,
  explanationVi: null,
  extras: null,
})

test('khoảng số câu', () => {
  expect(questionRange(group({ questions: [question(101)] }))).toBe('Câu 101')
  expect(
    questionRange(
      group({ questions: [131, 132, 133, 134].map((n) => question(n)) }),
    ),
  ).toBe('Câu 131–134')
  expect(
    questionRange(group({ questions: [question(null), question(null)] })),
  ).toBe('2 câu')
})

test('tóm tắt: loại và tiêu đề văn bản, hoặc câu hỏi đầu, cắt ở 120 ký tự', () => {
  expect(
    groupSummary(
      group({
        content: {
          passages: [{ kind: 'email', title: 'Re: order', text: 'x' }],
        },
      }),
    ),
  ).toBe('email: Re: order')
  expect(
    groupSummary(
      group({ content: { passage: { kind: 'notice', text: 'x' } } }),
    ),
  ).toBe('notice')
  const long = 'word '.repeat(40)
  const summary = groupSummary(group({ questions: [question(101, long)] }))
  expect(summary).toHaveLength(120)
  expect(summary.endsWith('…')).toBe(true)
})
