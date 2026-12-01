import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AuthPageShell } from './auth-page-shell'

test('renders the home logo link, the card content and the footer', () => {
  render(
    <MemoryRouter>
      <AuthPageShell footer={<p>Chân trang</p>}>
        <h1>Tiêu đề</h1>
      </AuthPageShell>
    </MemoryRouter>,
  )
  expect(screen.getByRole('main')).toBeVisible()
  expect(
    screen.getByRole('link', { name: 'TOX, về trang chủ' }),
  ).toHaveAttribute('href', '/')
  expect(
    screen.getByRole('heading', { level: 1, name: 'Tiêu đề' }),
  ).toBeVisible()
  expect(screen.getByText('Chân trang')).toBeVisible()
})
