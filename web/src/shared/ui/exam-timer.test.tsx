import { render, screen } from '@testing-library/react'
import { formatRemaining } from '@/shared/lib'
import { ExamTimer } from './exam-timer'

test('định dạng giờ còn lại', () => {
  expect(formatRemaining(75 * 60_000)).toBe('75:00')
  expect(formatRemaining(120 * 60_000)).toBe('120:00')
  expect(formatRemaining(65 * 60_000 + 9_000)).toBe('65:09')
  expect(formatRemaining(6_500)).toBe('0:07')
  expect(formatRemaining(-5)).toBe('0:00')
})

test('đổi màu theo mốc 5 phút và 1 phút, có nhãn đọc to', () => {
  const { rerender } = render(<ExamTimer remainingMs={10 * 60_000} />)
  const timer = screen.getByRole('timer')
  expect(timer).toHaveAttribute('data-level', 'normal')
  expect(timer).toHaveAccessibleName('Thời gian còn lại 10 phút')
  expect(timer).toHaveTextContent('10:00')

  rerender(<ExamTimer remainingMs={4 * 60_000} />)
  expect(timer).toHaveAttribute('data-level', 'warning')
  expect(screen.getByText('Còn 5 phút làm bài.')).toBeInTheDocument()

  rerender(<ExamTimer remainingMs={30_000} />)
  expect(timer).toHaveAttribute('data-level', 'danger')
  expect(screen.getByText('Còn 1 phút làm bài.')).toBeInTheDocument()
})
