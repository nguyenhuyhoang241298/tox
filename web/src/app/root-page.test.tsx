import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useSession, useSignOut } from '@/entities/session'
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

function mockSignOut(isPending: boolean) {
  const mutateAsync = vi.fn().mockResolvedValue(undefined)
  vi.mocked(useSignOut).mockReturnValue({ mutateAsync, isPending } as never)
  return mutateAsync
}

test('shows the learner home with a greeting and a sign-out button', async () => {
  const signOut = mockSignOut(false)
  mockSession({ user: { name: 'Lan' }, isPending: false })
  renderRoot()
  expect(screen.getByText('Xin chào, Lan!')).toBeInTheDocument()
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Đăng xuất' }))
  expect(signOut).toHaveBeenCalledTimes(1)
})

test('the sign-out button is disabled while signing out', () => {
  mockSignOut(true)
  mockSession({ user: { name: 'Lan' }, isPending: false })
  renderRoot()
  expect(screen.getByRole('button', { name: 'Đang đăng xuất…' })).toBeDisabled()
})

test('shows the landing page to visitors', () => {
  mockSession({ user: null, isPending: false })
  renderRoot()
  expect(screen.queryByText(/Xin chào/)).toBeNull()
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
})
