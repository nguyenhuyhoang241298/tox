import { Flag } from 'lucide-react'
import type {
  AnswerInput,
  OptionLetter,
  StudentGroup,
  StudentQuestion,
} from '@/entities/attempt'
import { AnswerOption, Badge } from '@/shared/ui'

/**
 * QuestionCard (DESIGN.md): chip số câu, đề bài `text-body-lg`, các lựa chọn cách nhau 12px trong `radiogroup`.
 * Part 6 không có đề bài riêng: hiện câu hướng dẫn trỏ về chỗ trống trong đoạn văn.
 */
export function QuestionPanel({
  group,
  question,
  answer,
  position,
  total,
  onChoose,
}: {
  group: StudentGroup
  question: StudentQuestion
  answer: AnswerInput | undefined
  position: number
  total: number
  onChoose: (letter: OptionLetter) => void
}) {
  const stemId = `stem-${question.id}`
  const stem =
    question.stem.trim() ||
    (group.part === 6
      ? `Chọn đáp án cho chỗ trống (${question.number}) trong đoạn văn.`
      : `Câu ${question.number}`)
  return (
    <section
      className="flex flex-col gap-4"
      aria-label={`Câu ${question.number}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="primary">Câu {question.number}</Badge>
        <span className="text-label text-muted-foreground tabular-nums">
          Part {group.part} · {position}/{total}
        </span>
        {answer?.isMarked && (
          <Badge variant="warning">
            <Flag strokeWidth={1.75} aria-hidden />
            Đã đánh dấu
          </Badge>
        )}
      </div>
      <p id={stemId} className="text-body-lg max-w-[65ch] whitespace-pre-line">
        {stem}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={stemId}
        className="flex flex-col gap-3"
      >
        {question.letters.map((letter) => (
          <AnswerOption
            key={letter}
            letter={letter}
            state={answer?.choice === letter ? 'selected' : 'default'}
            onClick={() => onChoose(letter)}
          >
            <span className="sr-only">{`${letter}. `}</span>
            {question.options?.[letter] ?? ''}
          </AnswerOption>
        ))}
      </div>
    </section>
  )
}
