import type { ExamDetail, PartNumber } from '@/entities/exam'
import { EDITABLE_PARTS, type EditablePart } from '../model/group-form'

/** Số nhóm và số câu đã có của một Part. */
export function partCounts(exam: ExamDetail, part: PartNumber) {
  const groups = exam.groups.filter((g) => g.part === part)
  return {
    groups: groups.length,
    questions: groups.reduce((sum, g) => sum + g.questions.length, 0),
  }
}

/** Part đã có form soạn trên web (Part 1–4 ở bước sau). */
export const isEditablePart = (part: number): part is EditablePart =>
  (EDITABLE_PARTS as readonly number[]).includes(part)
