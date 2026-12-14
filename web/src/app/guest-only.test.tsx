import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useSession } from '@/entities/session'
import { GuestOnly } from './guest-only'

vi.mock('@/entities/session')

function mockSession(user: { name: string } | null, isPending = false) {
  vi.mocked(useSession).mockReturnValue({
    user: user
      ? {
          id: '1',
          email: 'a@b.vn',
          aiChatEnabled: true,
          role: 'student' as const,
          ...user,
        }
      : null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending,
    refetch: vi.fn(),
  })
}

/** Trang khách có state riêng (như câu báo lỗi của /login) để kiểm tra nó không bị gỡ. */
function GuestPage() {
  const [failed, setFailed] = useState(false)
  return (
    <button type="button" onClick={() => setFailed(true)}>
      {failed ? 'Có lỗi' : 'Thử'}
    </button>
  )
}

function routes() {
  return (
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <GuestPage />
            </GuestOnly>
          }
        />
        <Route path="/" element={<p>Trang chủ</p>} />
      </Routes>
    </MemoryRouter>
  )
}

const renderGuestPage = () => render(routes())

test('renders nothing while the session first loads', () => {
  mockSession(null, true)
  const { container } = renderGuestPage()
  expect(container).toBeEmptyDOMElement()
})

test('sends a signed-in user home', () => {
  mockSession({ name: 'Lan' })
  renderGuestPage()
  expect(screen.getByText('Trang chủ')).toBeInTheDocument()
})

test('keeps the page mounted while the session refetches for a guest', () => {
  mockSession(null)
  const { rerender } = renderGuestPage()
  fireEvent.click(screen.getByRole('button', { name: 'Thử' }))

  // Better Auth: tải lại session khi chưa đăng nhập cũng báo isPending
  mockSession(null, true)
  rerender(routes())
  expect(screen.getByRole('button', { name: 'Có lỗi' })).toBeInTheDocument()
})
