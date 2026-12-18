import type { AnswerInput } from '@/entities/attempt'
import { readStorage, removeStorage, writeStorage } from '@/shared/lib'
import type { AnswerSheet } from './answer-sheet'

/** Bản phiếu trên máy, theo từng lượt: giữ đáp án qua lần tải lại trang và lúc mất mạng. */
const key = (attemptId: string) => `tox.attempt.${attemptId}`

const LETTERS = new Set(['A', 'B', 'C', 'D'])

function isAnswer(value: unknown): value is AnswerInput {
  if (typeof value !== 'object' || value === null) return false
  const a = value as Record<string, unknown>
  return (
    typeof a.questionId === 'string' &&
    (a.choice === null ||
      (typeof a.choice === 'string' && LETTERS.has(a.choice))) &&
    typeof a.isMarked === 'boolean' &&
    typeof a.timeSpentMs === 'number' &&
    typeof a.changeCount === 'number'
  )
}

export function readLocalSheet(attemptId: string): AnswerSheet | null {
  const raw = readStorage(key(attemptId))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { answers?: unknown; pending?: unknown }
    if (typeof parsed.answers !== 'object' || parsed.answers === null)
      return null
    const answers: Record<string, AnswerInput> = {}
    for (const value of Object.values(parsed.answers)) {
      if (isAnswer(value)) answers[value.questionId] = value
    }
    const pending = Array.isArray(parsed.pending)
      ? parsed.pending.filter(
          (id): id is string => typeof id === 'string' && id in answers,
        )
      : []
    return { answers, pending }
  } catch {
    return null
  }
}

export function writeLocalSheet(attemptId: string, sheet: AnswerSheet): void {
  writeStorage(key(attemptId), JSON.stringify(sheet))
}

/** Câu đang xem, để mở lại đúng chỗ. */
const currentKey = (attemptId: string) => `tox.attempt.${attemptId}.current`

export function readCurrentQuestion(attemptId: string): string | null {
  return readStorage(currentKey(attemptId))
}

export function writeCurrentQuestion(attemptId: string, id: string): void {
  writeStorage(currentKey(attemptId), id)
}

/** Nộp xong thì xóa bản trên máy. */
export function clearLocalSheet(attemptId: string): void {
  removeStorage(key(attemptId))
  removeStorage(currentKey(attemptId))
}
