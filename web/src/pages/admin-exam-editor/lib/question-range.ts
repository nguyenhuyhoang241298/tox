import type { ExamGroup } from '@/entities/exam'

/** "Câu 101" hoặc "Câu 131–134" theo số câu backend tính; nhóm chưa có số thì "N câu". */
export function questionRange(group: ExamGroup): string {
  const numbers = group.questions
    .map((q) => q.number)
    .filter((n): n is number => n !== null)
  if (numbers.length === 0) return `${group.questions.length} câu`
  const first = Math.min(...numbers)
  const last = Math.max(...numbers)
  return first === last ? `Câu ${first}` : `Câu ${first}–${last}`
}

/** Một dòng tóm tắt nhóm: tiêu đề/loại văn bản hoặc câu hỏi đầu, cắt ở 120 ký tự. */
export function groupSummary(group: ExamGroup): string {
  const content = group.content
  const passages = Array.isArray(content.passages)
    ? content.passages
    : content.passage
      ? [content.passage]
      : []
  const first = passages[0] as Record<string, unknown> | undefined
  const label = first
    ? [first.kind, first.title]
        .filter((x) => typeof x === 'string' && x)
        .join(': ')
    : ''
  const text = label || group.questions[0]?.stem || ''
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 120 ? `${clean.slice(0, 119)}…` : clean
}
