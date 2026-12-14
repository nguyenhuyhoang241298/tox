import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession } from '@/entities/session'
import { HomePage } from '../index'

vi.mock('@/entities/session')

test('greets the learner and links to the test library', () => {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: '1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: true,
      role: 'student',
    },
    sessionId: null,
    sessionCreatedAt: null,
    isPending: false,
    refetch: vi.fn(),
  })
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
