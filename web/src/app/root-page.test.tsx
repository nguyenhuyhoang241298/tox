import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession } from '@/entities/session'
import { RootPage } from './root-page'

vi.mock('@/entities/session')

function mockSession(value: {
  user: { name: string } | null
  isPending: boolean
}) {
  vi.mocked(useSession).mockReturnValue({
    user: value.user ? { id: '1', email: 'a@b.vn', ...value.user } : null,
    isPending: value.isPending,
    refetch: vi.fn(),
  })
}

function renderRoot() {
  return render(
    <MemoryRouter>
      <RootPage />
    </MemoryRouter>,
  )
}

test('renders nothing while the session is loading', () => {
  mockSession({ user: null, isPending: true })
  const { container } = renderRoot()
  expect(container).toBeEmptyDOMElement()
})

test('shows the learner home with a greeting and no sign-out button', () => {
  mockSession({ user: { name: 'Lan' }, isPending: false })
  renderRoot()
  expect(screen.getByText('Xin chào, Lan!')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Đăng xuất/ })).toBeNull()
})

test('shows the landing page to visitors', () => {
  mockSession({ user: null, isPending: false })
  renderRoot()
  expect(screen.queryByText(/Xin chào/)).toBeNull()
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
})
