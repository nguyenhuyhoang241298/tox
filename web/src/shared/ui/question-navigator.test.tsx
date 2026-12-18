import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QuestionNavigator } from './question-navigator'

test('mỗi ô nói rõ đã làm, đánh dấu, đang xem; bấm thì chọn câu', async () => {
  const onSelect = vi.fn()
  render(
    <QuestionNavigator
      currentId="q2"
      onSelect={onSelect}
      items={[
        { id: 'q1', number: 101, answered: true, marked: false },
        { id: 'q2', number: 102, answered: false, marked: true },
      ]}
    />,
  )
  expect(
    screen.getByRole('button', { name: 'Câu 101, đã làm' }),
  ).toBeInTheDocument()
  const current = screen.getByRole('button', {
    name: 'Câu 102, chưa làm, đánh dấu, đang xem',
  })
  expect(current).toHaveAttribute('aria-current', 'step')
  await userEvent.click(screen.getByRole('button', { name: 'Câu 101, đã làm' }))
  expect(onSelect).toHaveBeenCalledWith('q1')
})
