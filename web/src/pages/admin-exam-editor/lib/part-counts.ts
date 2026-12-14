import type { ExamDetail, PartNumber } from '@/entities/exam'

/** Số nhóm và số câu đã có của một Part. */
export function partCounts(exam: ExamDetail, part: PartNumber) {
  const groups = exam.groups.filter((g) => g.part === part)
  return {
    groups: groups.length,
    questions: groups.reduce((sum, g) => sum + g.questions.length, 0),
  }
}
