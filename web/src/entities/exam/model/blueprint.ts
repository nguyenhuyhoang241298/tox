/**
 * Cấu trúc 7 Part, rút gọn từ `backend/src/api/exams/blueprint.ts` (nguồn sự thật). Web chỉ dùng để hiển thị
 * tiến độ và chọn loại nhóm; kiểm tra đúng/sai do backend làm.
 */
export const PART_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const
export type PartNumber = (typeof PART_NUMBERS)[number]

export type PartInfo = {
  name: string
  skill: 'listening' | 'reading'
  questions: number
  groups: number
  setTypes: readonly string[]
}

export const PART_INFO: Record<PartNumber, PartInfo> = {
  1: {
    name: 'Mô tả tranh',
    skill: 'listening',
    questions: 6,
    groups: 6,
    setTypes: ['photo'],
  },
  2: {
    name: 'Hỏi – đáp',
    skill: 'listening',
    questions: 25,
    groups: 25,
    setTypes: ['question_response'],
  },
  3: {
    name: 'Hội thoại',
    skill: 'listening',
    questions: 39,
    groups: 13,
    setTypes: ['conversation', 'conversation_three_speakers'],
  },
  4: {
    name: 'Bài nói',
    skill: 'listening',
    questions: 30,
    groups: 10,
    setTypes: ['talk'],
  },
  5: {
    name: 'Hoàn thành câu',
    skill: 'reading',
    questions: 30,
    groups: 30,
    setTypes: ['incomplete_sentence'],
  },
  6: {
    name: 'Hoàn thành đoạn văn',
    skill: 'reading',
    questions: 16,
    groups: 4,
    setTypes: ['text_completion'],
  },
  7: {
    name: 'Đọc hiểu',
    skill: 'reading',
    questions: 54,
    groups: 15,
    setTypes: ['single_passage', 'multiple_passages'],
  },
}

export const SET_TYPE_LABELS: Record<string, string> = {
  photo: 'Tranh',
  question_response: 'Hỏi – đáp',
  conversation: 'Hội thoại 2 người',
  conversation_three_speakers: 'Hội thoại 3 người',
  talk: 'Bài nói',
  incomplete_sentence: 'Câu điền từ',
  text_completion: 'Đoạn văn 4 chỗ trống',
  single_passage: 'Bộ 1 văn bản',
  multiple_passages: 'Bộ 2–3 văn bản',
}

export function isPartNumber(value: number): value is PartNumber {
  return (PART_NUMBERS as readonly number[]).includes(value)
}

/** Giọng đọc phần nghe (khớp backend `ACCENTS`, `GENDERS`). */
export const ACCENTS = ['Am', 'Br', 'Cn', 'Au'] as const
export type Accent = (typeof ACCENTS)[number]
export const ACCENT_LABELS: Record<Accent, string> = {
  Am: 'Mỹ',
  Br: 'Anh',
  Cn: 'Canada',
  Au: 'Úc',
}
export const GENDERS = ['M', 'W'] as const
export type Gender = (typeof GENDERS)[number]
export const GENDER_LABELS: Record<Gender, string> = { M: 'Nam', W: 'Nữ' }
