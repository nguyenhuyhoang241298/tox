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

const str = (value: unknown) => (typeof value === 'string' ? value : '')

/** Tóm tắt nhóm nghe: chủ đề, loại bài nói, lượt thoại đầu hoặc mô tả ảnh. */
function listeningLabel(content: Record<string, unknown>): string {
  const script = Array.isArray(content.script) ? content.script : []
  const firstTurn = (script[0] ?? {}) as Record<string, unknown>
  const image = (content.image ?? {}) as Record<string, unknown>
  return (
    str(content.topic) ||
    str(content.talkType) ||
    str(firstTurn.text) ||
    str(image.altText)
  )
}

/** Một dòng tóm tắt nhóm: tiêu đề/loại văn bản, chủ đề nghe hoặc câu hỏi đầu, cắt ở 120 ký tự. */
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
  const text =
    label ||
    (group.part <= 4 ? listeningLabel(content) : '') ||
    group.questions[0]?.stem ||
    ''
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 120 ? `${clean.slice(0, 119)}…` : clean
}
