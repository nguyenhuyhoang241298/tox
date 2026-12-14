import { renderHook } from '@testing-library/react'
import { authClient } from '@/shared/api'
import { useSession } from './use-session'

vi.mock('@/shared/api', () => ({
  authClient: { useSession: vi.fn(), signOut: vi.fn() },
}))

const clientSession = vi.mocked(authClient.useSession)

test('exposes when the current session was created', () => {
  clientSession.mockReturnValue({
    data: {
      user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
      session: { id: 's1', createdAt: '2026-12-03T05:00:00.000Z' },
    },
    isPending: false,
    refetch: vi.fn(),
  } as never)

  const { result } = renderHook(() => useSession())

  expect(result.current.sessionId).toBe('s1')
  expect(result.current.sessionCreatedAt).toEqual(
    new Date('2026-12-03T05:00:00.000Z'),
  )
})

test('signed out: no session time', () => {
  clientSession.mockReturnValue({
    data: null,
    isPending: false,
    refetch: vi.fn(),
  } as never)

  const { result } = renderHook(() => useSession())

  expect(result.current.sessionCreatedAt).toBeNull()
})

test('aiChatEnabled defaults to true when the field is missing', () => {
  clientSession.mockReturnValue({
    data: {
      user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
      session: { id: 's1', createdAt: '2026-12-03T05:00:00.000Z' },
    },
    isPending: false,
    refetch: vi.fn(),
  } as never)

  expect(
    renderHook(() => useSession()).result.current.user?.aiChatEnabled,
  ).toBe(true)
})

test('aiChatEnabled keeps false', () => {
  clientSession.mockReturnValue({
    data: {
      user: {
        id: 'u1',
        name: 'Lan',
        email: 'lan@example.vn',
        aiChatEnabled: false,
      },
      session: { id: 's1', createdAt: '2026-12-03T05:00:00.000Z' },
    },
    isPending: false,
    refetch: vi.fn(),
  } as never)

  expect(
    renderHook(() => useSession()).result.current.user?.aiChatEnabled,
  ).toBe(false)
})

test('role comes from the session and defaults to student', () => {
  clientSession.mockReturnValue({
    data: {
      user: { id: 'u1', name: 'Lan', email: 'lan@example.vn', role: 'editor' },
      session: { id: 's1', createdAt: '2026-12-03T05:00:00.000Z' },
    },
    isPending: false,
    refetch: vi.fn(),
  } as never)
  expect(renderHook(() => useSession()).result.current.user?.role).toBe(
    'editor',
  )

  clientSession.mockReturnValue({
    data: {
      user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
      session: { id: 's1', createdAt: '2026-12-03T05:00:00.000Z' },
    },
    isPending: false,
    refetch: vi.fn(),
  } as never)
  expect(renderHook(() => useSession()).result.current.user?.role).toBe(
    'student',
  )
})
