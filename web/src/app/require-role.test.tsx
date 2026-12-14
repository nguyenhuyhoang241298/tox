import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { CONTENT_ROLES, useSession, type UserRole } from '@/entities/session'
import { RequireRole } from './require-role'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))

function mockSession(role: UserRole | null) {
  vi.mocked(useSession).mockReturnValue({
    user: role
      ? { id: '1', name: 'Lan', email: 'a@b.vn', aiChatEnabled: true, role }
      : null,
    sessionId: null,
    sessionCreatedAt: null,
    isPending: false,
    refetch: vi.fn(),
  })
}

function LoginProbe() {
  const { pathname, search } = useLocation()
  return <p>{`${pathname}${search}`}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/admin/exams"
          element={
            <RequireRole roles={CONTENT_ROLES}>
              <p>Trang quản trị</p>
            </RequireRole>
          }
        />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('khách được đưa tới /login rồi quay lại', () => {
  mockSession(null)
  renderAt('/admin/exams')
  expect(
    screen.getByText('/login?redirectTo=%2Fadmin%2Fexams'),
  ).toBeInTheDocument()
})

test('học viên thấy trang không có quyền', () => {
  mockSession('student')
  renderAt('/admin/exams')
  expect(
    screen.getByRole('heading', { name: 'Bạn không có quyền vào trang này' }),
  ).toBeInTheDocument()
  expect(screen.queryByText('Trang quản trị')).toBeNull()
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute(
    'href',
    '/',
  )
})

test.each(['editor', 'reviewer', 'admin'] as const)('%s vào được', (role) => {
  mockSession(role)
  renderAt('/admin/exams')
  expect(screen.getByText('Trang quản trị')).toBeInTheDocument()
})
