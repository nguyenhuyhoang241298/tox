import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession, useSignOut } from '@/entities/session'
import { HomePage } from '../index'

vi.mock('@/entities/session')

test('greets the learner and links to the test library', () => {
  vi.mocked(useSession).mockReturnValue({
    user: { id: '1', name: 'Lan', email: 'lan@example.vn' },
    isPending: false,
    refetch: vi.fn(),
  })
  vi.mocked(useSignOut).mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  } as never)
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
  expect(screen.getByText('TOX')).toBeInTheDocument()
  expect(screen.getByText('Xin chào, Lan!')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Vào kho đề/ })).toHaveAttribute(
    'href',
    '/tests',
  )
})
