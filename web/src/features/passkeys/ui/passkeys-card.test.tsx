import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { authClient } from '@/shared/api'
import { RATE_LIMITED_MESSAGE } from '@/shared/lib'
import { PasskeysCard } from './passkeys-card'

vi.mock('@/entities/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/entities/session')>()),
  useSession: () => ({
    user: { id: 'u1', name: 'Lan', email: 'lan@example.vn' },
    sessionId: 's1',
    sessionCreatedAt: new Date(),
    isPending: false,
    refetch: vi.fn(),
  }),
}))
vi.mock('@/shared/api', () => ({
  authClient: {
    passkey: {
      listUserPasskeys: vi.fn(),
      addPasskey: vi.fn(),
      updatePasskey: vi.fn(),
      deletePasskey: vi.fn(),
    },
    signOut: vi.fn(),
  },
}))

const list = vi.mocked(authClient.passkey.listUserPasskeys)
const add = vi.mocked(authClient.passkey.addPasskey)
const update = vi.mocked(authClient.passkey.updatePasskey)
const remove = vi.mocked(authClient.passkey.deletePasskey)
const signOut = vi.mocked(authClient.signOut)

const ok = (data: unknown) => ({ data, error: null }) as never
const fail = (status: number, code?: string) =>
  ({ data: null, error: { status, code, message: 'x' } }) as never
const never = () => new Promise<never>(() => {})
function deferred() {
  let resolve!: (value: unknown) => void
  const promise = new Promise((r) => (resolve = r))
  return { promise: promise as never, resolve }
}

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const laptop = {
  id: 'pk1',
  name: 'Chrome trên Windows',
  createdAt: '2026-12-03T05:00:00.000Z',
  lastUsedAt: null,
  credentialID: 'c1',
  deviceType: 'multiDevice',
  backedUp: true,
}
const phone = {
  id: 'pk2',
  name: 'iPhone',
  createdAt: '2026-12-01T05:00:00.000Z',
  lastUsedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  credentialID: 'c2',
  deviceType: 'multiDevice',
  backedUp: true,
}

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.pathname + location.search}</p>
}

function renderCard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/settings/security']}>
        <PasskeysCard />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Dòng của passkey có tên `name`. */
async function row(name: string) {
  const label = await screen.findByText(name)
  return label.closest('li') as HTMLElement
}

beforeEach(() => {
  list.mockReset()
  add.mockReset()
  update.mockReset()
  remove.mockReset()
  signOut.mockReset()
  vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {})
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(CHROME_WINDOWS)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('shows the title, the description and each passkey with its dates', async () => {
  list.mockResolvedValue(ok([phone, laptop]))
  renderCard()

  expect(screen.getByText('Passkey')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Đăng nhập bằng vân tay, khuôn mặt hoặc mã khóa màn hình thay cho mật khẩu.',
    ),
  ).toBeInTheDocument()
  expect(
    within(await row('Chrome trên Windows')).getByText(
      'Tạo 03/12/2026 · Chưa dùng',
    ),
  ).toBeInTheDocument()
  expect(
    within(await row('iPhone')).getByText(
      'Tạo 01/12/2026 · Dùng lần cuối 2 giờ trước',
    ),
  ).toBeInTheDocument()
  // Mới tạo lên đầu
  const items = screen.getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('Chrome trên Windows')
})

test('empty list: says there is no passkey yet', async () => {
  list.mockResolvedValue(ok([]))
  renderCard()

  expect(await screen.findByText('Chưa có passkey nào.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Thêm passkey' })).toBeEnabled()
})

test('load error: shows the error and "Thử lại" loads again', async () => {
  list.mockResolvedValueOnce(fail(500)).mockResolvedValue(ok([laptop]))
  renderCard()

  expect(
    await screen.findByText('Không tải được danh sách passkey.'),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))

  expect(await screen.findByText('Chrome trên Windows')).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(2)
})

test('two quick clicks on "Thêm passkey" call addPasskey once with the device name, then the list reloads', async () => {
  list.mockResolvedValueOnce(ok([])).mockResolvedValue(ok([laptop]))
  const call = deferred()
  add.mockReturnValue(call.promise)
  renderCard()

  const button = await screen.findByRole('button', { name: 'Thêm passkey' })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(
    await screen.findByRole('button', { name: 'Đang thêm…' }),
  ).toBeDisabled()
  expect(add).toHaveBeenCalledTimes(1)
  expect(add).toHaveBeenCalledWith({ name: 'Chrome trên Windows' })

  call.resolve(ok({ id: 'pk1' }))
  expect(await screen.findByText('Đã thêm passkey.')).toBeInTheDocument()
  expect(await screen.findByText('Chrome trên Windows')).toBeInTheDocument()
  expect(list).toHaveBeenCalledTimes(2)
})

test.each([
  'ERROR_CEREMONY_ABORTED',
  'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
  'AUTH_CANCELLED',
])('closing the browser dialog (%s) shows nothing', async (code) => {
  list.mockResolvedValue(ok([]))
  add.mockResolvedValue(fail(400, code))
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Thêm passkey' }))

  expect(
    await screen.findByRole('button', { name: 'Thêm passkey' }),
  ).toBeEnabled()
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('a passkey already on this device: says so', async () => {
  list.mockResolvedValue(ok([laptop]))
  add.mockResolvedValue(fail(400, 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'))
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Thêm passkey' }))

  expect(
    await screen.findByText('Thiết bị này đã có passkey cho TOX.'),
  ).toBeInTheDocument()
})

test('add returns 403 SESSION_NOT_FRESH: "Đăng nhập lại" signs out, then goes to /login with redirectTo', async () => {
  list.mockResolvedValue(ok([]))
  add.mockResolvedValue(fail(403, 'SESSION_NOT_FRESH'))
  signOut.mockResolvedValue(ok({ success: true }))
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Thêm passkey' }))
  expect(
    await screen.findByText('Vì an toàn, hãy đăng nhập lại để tiếp tục.'),
  ).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập lại' }))

  await waitFor(() =>
    expect(screen.getByTestId('location').textContent).toBe(
      '/login?redirectTo=%2Fsettings%2Fsecurity',
    ),
  )
  expect(signOut).toHaveBeenCalledTimes(1)
})

test('add fails for another reason: generic message', async () => {
  list.mockResolvedValue(ok([]))
  add.mockResolvedValue(fail(500, 'UNKNOWN_ERROR'))
  renderCard()

  fireEvent.click(await screen.findByRole('button', { name: 'Thêm passkey' }))

  expect(
    await screen.findByText('Không tạo được passkey. Vui lòng thử lại.'),
  ).toBeInTheDocument()
})

test('rename: "Lưu" sends the trimmed name, then shows success and the new name', async () => {
  list
    .mockResolvedValueOnce(ok([laptop]))
    .mockResolvedValue(ok([{ ...laptop, name: 'Laptop cơ quan' }]))
  update.mockResolvedValue(ok({ passkey: { ...laptop } }))
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Đổi tên',
    }),
  )
  const input = screen.getByLabelText('Tên passkey')
  expect(input).toHaveValue('Chrome trên Windows')
  fireEvent.change(input, { target: { value: '  Laptop cơ quan  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

  expect(await screen.findByText('Đã đổi tên passkey.')).toBeInTheDocument()
  expect(update).toHaveBeenCalledWith({ id: 'pk1', name: 'Laptop cơ quan' })
  expect(await screen.findByText('Laptop cơ quan')).toBeInTheDocument()
  expect(screen.queryByLabelText('Tên passkey')).not.toBeInTheDocument()
})

test.each(['   ', 'x'.repeat(51)])(
  'rename: invalid name %j shows an error by the field and sends nothing',
  async (value) => {
    list.mockResolvedValue(ok([laptop]))
    renderCard()

    fireEvent.click(
      within(await row('Chrome trên Windows')).getByRole('button', {
        name: 'Đổi tên',
      }),
    )
    fireEvent.change(screen.getByLabelText('Tên passkey'), {
      target: { value },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

    expect(
      await screen.findByText('Tên passkey từ 1 đến 50 ký tự.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Tên passkey')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(update).not.toHaveBeenCalled()
  },
)

test('rename: two quick clicks on "Lưu" send one request', async () => {
  list.mockResolvedValue(ok([laptop]))
  update.mockImplementation(never)
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Đổi tên',
    }),
  )
  fireEvent.change(screen.getByLabelText('Tên passkey'), {
    target: { value: 'Laptop' },
  })
  const save = screen.getByRole('button', { name: 'Lưu' })
  fireEvent.click(save)
  fireEvent.click(save)

  expect(
    await screen.findByRole('button', { name: 'Đang lưu…' }),
  ).toBeDisabled()
  expect(update).toHaveBeenCalledTimes(1)
})

test('rename: "Hủy" closes the field without sending', async () => {
  list.mockResolvedValue(ok([laptop]))
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Đổi tên',
    }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))

  expect(screen.queryByLabelText('Tên passkey')).not.toBeInTheDocument()
  expect(screen.getByText('Chrome trên Windows')).toBeInTheDocument()
  expect(update).not.toHaveBeenCalled()
})

test('rename fails: generic message', async () => {
  list.mockResolvedValue(ok([laptop]))
  update.mockResolvedValue(fail(500))
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Đổi tên',
    }),
  )
  fireEvent.change(screen.getByLabelText('Tên passkey'), {
    target: { value: 'Laptop' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))

  expect(
    await screen.findByText('Không đổi được tên. Vui lòng thử lại.'),
  ).toBeInTheDocument()
})

test('delete: two quick clicks call deletePasskey once; on success the row goes away', async () => {
  list.mockResolvedValueOnce(ok([laptop, phone])).mockResolvedValue(ok([phone]))
  const call = deferred()
  remove.mockReturnValue(call.promise)
  renderCard()

  const button = within(await row('Chrome trên Windows')).getByRole('button', {
    name: 'Xóa',
  })
  fireEvent.click(button)
  fireEvent.click(button)

  expect(
    await screen.findByRole('button', { name: 'Đang xóa…' }),
  ).toBeDisabled()
  expect(remove).toHaveBeenCalledTimes(1)
  expect(remove).toHaveBeenCalledWith({ id: 'pk1' })

  call.resolve(ok({ status: true }))
  expect(await screen.findByText('Đã xóa passkey.')).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByText('Chrome trên Windows')).not.toBeInTheDocument(),
  )
  expect(screen.getByText('iPhone')).toBeInTheDocument()
})

test('delete returns 403 SESSION_NOT_FRESH: asks to sign in again', async () => {
  list.mockResolvedValue(ok([laptop]))
  remove.mockResolvedValue(fail(403, 'SESSION_NOT_FRESH'))
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Xóa',
    }),
  )

  expect(
    await screen.findByText('Vì an toàn, hãy đăng nhập lại để tiếp tục.'),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Đăng nhập lại' }),
  ).toBeInTheDocument()
})

test('delete returns 429: shared rate-limit message', async () => {
  list.mockResolvedValue(ok([laptop]))
  remove.mockResolvedValue(fail(429))
  renderCard()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Xóa',
    }),
  )

  expect(await screen.findByText(RATE_LIMITED_MESSAGE)).toBeInTheDocument()
})

test('no WebAuthn: no add button, says so, deleting still works', async () => {
  vi.stubGlobal('PublicKeyCredential', undefined)
  list.mockResolvedValueOnce(ok([laptop])).mockResolvedValue(ok([]))
  remove.mockResolvedValue(ok({ status: true }))
  renderCard()

  expect(
    await screen.findByText('Trình duyệt này không hỗ trợ passkey.'),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Thêm passkey' }),
  ).not.toBeInTheDocument()

  fireEvent.click(
    within(await row('Chrome trên Windows')).getByRole('button', {
      name: 'Xóa',
    }),
  )
  expect(await screen.findByText('Đã xóa passkey.')).toBeInTheDocument()
  expect(remove).toHaveBeenCalledWith({ id: 'pk1' })
})
