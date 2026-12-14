import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useSession } from '@/entities/session'
import { authClient } from '@/shared/api'
import { AiChatToggleCard } from './ai-chat-toggle-card'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', () => ({
  authClient: { updateUser: vi.fn() },
}))

const updateUser = vi.mocked(authClient.updateUser)
const refetch = vi.fn()

function mockSession(aiChatEnabled: boolean) {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: 'u1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled,
      role: 'student',
    },
    sessionId: 's1',
    sessionCreatedAt: new Date(),
    isPending: false,
    refetch,
  })
}

function deferred() {
  let resolve!: (value: unknown) => void
  const promise = new Promise((r) => (resolve = r))
  return { promise: promise as never, resolve }
}

function renderCard() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { mutations: { retry: false } } })
      }
    >
      <MemoryRouter>
        <AiChatToggleCard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return screen.getByRole('switch', { name: 'Hiện bong bóng chat AI' })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSession(true)
})

test('the switch reflects aiChatEnabled', () => {
  expect(renderCard()).toBeChecked()
})

test('the switch is off when aiChatEnabled is false', () => {
  mockSession(false)
  expect(renderCard()).not.toBeChecked()
})

test('click sends the new value, disables the switch and shows the pending label', async () => {
  const pending = deferred()
  updateUser.mockReturnValue(pending.promise)
  const toggle = renderCard()
  fireEvent.click(toggle)
  await waitFor(() =>
    expect(updateUser).toHaveBeenCalledWith({ aiChatEnabled: false }),
  )
  expect(await screen.findByText('Đang lưu…')).toBeInTheDocument()
  expect(toggle).toBeDisabled()
  pending.resolve({ data: {}, error: null })
  await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(toggle).toBeEnabled())
})

test('two synchronous clicks send one request', async () => {
  updateUser.mockReturnValue(deferred().promise)
  const toggle = renderCard()
  fireEvent.click(toggle)
  fireEvent.click(toggle)
  await waitFor(() => expect(updateUser).toHaveBeenCalledTimes(1))
  await new Promise((r) => setTimeout(r, 20))
  expect(updateUser).toHaveBeenCalledTimes(1)
})

test('on failure shows an alert and the switch keeps its old value', async () => {
  updateUser.mockResolvedValue({
    data: null,
    error: { status: 500, message: 'x' },
  } as never)
  const toggle = renderCard()
  fireEvent.click(toggle)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(refetch).not.toHaveBeenCalled()
  expect(toggle).toBeChecked()
})
