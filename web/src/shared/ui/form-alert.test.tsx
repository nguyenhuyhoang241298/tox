import { render, screen } from '@testing-library/react'
import { FormAlert } from './form-alert'

test('announces the message as an alert', () => {
  render(<FormAlert>Có lỗi xảy ra.</FormAlert>)
  expect(screen.getByRole('alert')).toHaveTextContent('Có lỗi xảy ra.')
})

test('shows the action inside the same alert', () => {
  render(
    <FormAlert action={<a href="/x">Làm gì đó</a>}>Có lỗi xảy ra.</FormAlert>,
  )
  expect(screen.getByRole('alert')).toContainElement(
    screen.getByRole('link', { name: 'Làm gì đó' }),
  )
})
