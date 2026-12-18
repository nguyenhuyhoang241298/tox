import { Fragment, type ReactNode } from 'react'
import { ReadingPassage } from '@/shared/ui'
import { passagesOf } from '../model/passages'
import type { StudentGroup } from '../model/types'

const KIND_LABELS: Record<string, string> = {
  email: 'Email',
  letter: 'Thư',
  memo: 'Bản ghi nhớ',
  notice: 'Thông báo',
  advertisement: 'Quảng cáo',
  article: 'Bài báo',
  form: 'Biểu mẫu',
  schedule: 'Lịch',
  invoice: 'Hóa đơn',
  text_message: 'Tin nhắn',
  chat: 'Trò chuyện trực tuyến',
  web_page: 'Trang web',
  review: 'Đánh giá',
  table: 'Bảng',
}

const BLANK = /\{\{(\d+)\}\}/g

/**
 * Một đoạn văn: dòng trống tách đoạn, xuống dòng giữ nguyên. Part 6: `{{k}}` thành "(số câu) ______"; chỗ trống của
 * câu đang xem in đậm màu nhấn để dễ tìm.
 */
function PassageText({
  text,
  blankNumbers,
  currentNumber,
}: {
  text: string
  blankNumbers: number[]
  currentNumber?: number
}) {
  const paragraphs = text.split(/\n\s*\n/)
  return paragraphs.map((paragraph, i) => {
    const parts: ReactNode[] = []
    let last = 0
    for (const match of paragraph.matchAll(BLANK)) {
      const index = match.index ?? 0
      parts.push(paragraph.slice(last, index))
      const number = blankNumbers[Number(match[1]) - 1]
      const current = number !== undefined && number === currentNumber
      parts.push(
        <span
          key={index}
          className={
            current
              ? 'text-paper-accent font-semibold underline underline-offset-4'
              : undefined
          }
          aria-current={current ? 'true' : undefined}
        >
          {number === undefined ? '______' : `(${number}) ______`}
        </span>,
      )
      last = index + match[0].length
    }
    parts.push(paragraph.slice(last))
    return (
      <p key={i} className="whitespace-pre-line">
        {parts.map((part, k) => (
          <Fragment key={k}>{part}</Fragment>
        ))}
      </p>
    )
  })
}

/**
 * Đoạn văn của nhóm câu Part 6–7 (chế độ đọc: nền giấy, chữ Literata). `currentNumber`: câu đang xem, chỗ trống của
 * câu đó được làm nổi bật.
 */
export function PassagePanel({
  group,
  currentNumber,
}: {
  group: StudentGroup
  currentNumber?: number
}) {
  const numbers = group.questions.map((q) => q.number)
  const range =
    numbers.length > 1
      ? `Câu ${numbers[0]}–${numbers[numbers.length - 1]}`
      : `Câu ${numbers[0]}`
  const passages = passagesOf(group)
  return (
    <div className="flex flex-col gap-4">
      {passages.map((passage, i) => (
        <ReadingPassage
          key={i}
          meta={[
            `Part ${group.part}`,
            range,
            passages.length > 1 ? `Đoạn ${i + 1}` : null,
            passage.title ?? KIND_LABELS[passage.kind] ?? null,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <PassageText
            text={passage.text}
            blankNumbers={numbers}
            currentNumber={currentNumber}
          />
        </ReadingPassage>
      ))}
    </div>
  )
}
