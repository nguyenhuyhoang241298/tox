import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SettingsLayout } from './settings-layout'

test('lists every section with the current one marked', () => {
  render(
    <MemoryRouter initialEntries={['/settings/security']}>
      <Routes>
        <Route path="/settings" element={<SettingsLayout />}>
          <Route path="security" element={<p>nội dung bảo mật</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Cài đặt' }),
  ).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'Mục cài đặt' })
  expect(nav).toContainElement(screen.getByRole('link', { name: 'Bảo mật' }))
  expect(screen.getByRole('link', { name: 'Bảo mật' })).toHaveAttribute(
    'href',
    '/settings/security',
  )
  expect(screen.getByRole('link', { name: 'Bảo mật' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  expect(screen.getByText('nội dung bảo mật')).toBeInTheDocument()
  expect(nav.querySelector('ul')).toHaveClass('md:gap-2')
})
