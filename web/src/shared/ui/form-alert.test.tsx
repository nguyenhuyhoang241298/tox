import { render, screen } from '@testing-library/react'
import { FormAlert } from './form-alert'

test('announces the message as an alert', () => {
  render(<FormAlert>Có lỗi xảy ra.</FormAlert>)
  expect(screen.getByRole('alert')).toHaveTextContent('Có lỗi xảy ra.')
})
