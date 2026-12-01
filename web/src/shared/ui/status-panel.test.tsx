import { render, screen } from '@testing-library/react'
import { StatusPanel } from './status-panel'

test('focuses the heading on mount and renders the body', () => {
  render(
    <StatusPanel icon={<svg />} title="Xong rồi">
      <p>Nội dung</p>
    </StatusPanel>,
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Xong rồi' }),
  ).toHaveFocus()
  expect(screen.getByText('Nội dung')).toBeVisible()
})
