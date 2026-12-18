import type { AnswerInput, OptionLetter } from '@/entities/attempt'

/**
 * Phiếu trả lời của một lượt: đáp án từng câu (giá trị tuyệt đối, đúng dạng gửi server) và các câu đã đổi mà server
 * chưa nhận (`pending`, theo thứ tự đổi).
 */
export interface AnswerSheet {
  answers: Record<string, AnswerInput>
  pending: string[]
}

export type SheetAction =
  | { type: 'choose'; questionId: string; choice: OptionLetter }
  | { type: 'toggleMark'; questionId: string }
  | { type: 'addTime'; questionId: string; ms: number }
  /** Server đã nhận các bản này: câu nào chưa đổi thêm từ lúc gửi thì hết chờ. */
  | { type: 'sent'; answers: AnswerInput[] }

export const emptyAnswer = (questionId: string): AnswerInput => ({
  questionId,
  choice: null,
  isMarked: false,
  timeSpentMs: 0,
  changeCount: 0,
})

/** Thời gian mỗi câu server nhận tối đa 4 giờ. */
const MAX_TIME_MS = 4 * 60 * 60_000

function update(
  sheet: AnswerSheet,
  questionId: string,
  change: (a: AnswerInput) => AnswerInput,
): AnswerSheet {
  const current = sheet.answers[questionId] ?? emptyAnswer(questionId)
  return {
    answers: { ...sheet.answers, [questionId]: change(current) },
    pending: sheet.pending.includes(questionId)
      ? sheet.pending
      : [...sheet.pending, questionId],
  }
}

export const sameAnswer = (a: AnswerInput, b: AnswerInput) =>
  a.choice === b.choice &&
  a.isMarked === b.isMarked &&
  a.timeSpentMs === b.timeSpentMs &&
  a.changeCount === b.changeCount

export function sheetReducer(
  sheet: AnswerSheet,
  action: SheetAction,
): AnswerSheet {
  switch (action.type) {
    case 'choose': {
      const current = sheet.answers[action.questionId]
      if (current?.choice === action.choice) return sheet
      return update(sheet, action.questionId, (a) => ({
        ...a,
        choice: action.choice,
        // Đổi từ đáp án này sang đáp án khác mới tính là một lần đổi
        changeCount: a.choice === null ? a.changeCount : a.changeCount + 1,
      }))
    }
    case 'toggleMark':
      return update(sheet, action.questionId, (a) => ({
        ...a,
        isMarked: !a.isMarked,
      }))
    case 'addTime': {
      const ms = Math.round(action.ms)
      if (ms <= 0) return sheet
      return update(sheet, action.questionId, (a) => ({
        ...a,
        timeSpentMs: Math.min(MAX_TIME_MS, a.timeSpentMs + ms),
      }))
    }
    case 'sent': {
      const done = new Set(
        action.answers
          .filter((a) => {
            const current = sheet.answers[a.questionId]
            return current !== undefined && sameAnswer(current, a)
          })
          .map((a) => a.questionId),
      )
      if (done.size === 0) return sheet
      return { ...sheet, pending: sheet.pending.filter((id) => !done.has(id)) }
    }
  }
}

/** Các câu đang chờ gửi, đúng dạng body của `PATCH /attempts/:id/answers`. */
export function pendingAnswers(sheet: AnswerSheet): AnswerInput[] {
  return sheet.pending
    .map((id) => sheet.answers[id])
    .filter((a): a is AnswerInput => a !== undefined)
}

/**
 * Phiếu lúc mở phòng thi: đáp án server, rồi đè bằng các câu trên máy chưa kịp gửi (máy mới hơn server). Câu trên máy
 * không thuộc đề (bản lưu cũ, sửa tay) thì bỏ.
 */
export function initialSheet(
  server: AnswerInput[],
  local: AnswerSheet | null,
  questionIds: ReadonlySet<string>,
): AnswerSheet {
  const answers: Record<string, AnswerInput> = {}
  for (const a of server) answers[a.questionId] = a
  const pending: string[] = []
  for (const id of local?.pending ?? []) {
    const a = local?.answers[id]
    if (!a || !questionIds.has(id) || pending.includes(id)) continue
    answers[id] = a
    pending.push(id)
  }
  return { answers, pending }
}
