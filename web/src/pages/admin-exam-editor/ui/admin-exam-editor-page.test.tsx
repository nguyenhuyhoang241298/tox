import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type {
  AudioScript,
  ExamDetail,
  ExamGroup,
  GroupInput,
  ValidationReport,
} from '@/entities/exam'
import { useSession, type UserRole } from '@/entities/session'
import { ApiError, apiRequest } from '@/shared/api'
import { AdminExamEditorPage } from './admin-exam-editor-page'

vi.mock('@/entities/session/model/use-session', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSession: vi.fn(),
}))
vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiRequest: vi.fn(),
}))

const FIRST_NUMBER: Record<number, number> = {
  1: 1,
  2: 7,
  3: 32,
  4: 71,
  5: 101,
  6: 131,
  7: 147,
}

/** Backend giả trong bộ nhớ: đủ các route trình sửa dùng, đánh số câu như backend. */
function fakeBackend(initial: ExamDetail) {
  let exam = structuredClone(initial)
  let report: ValidationReport = { issues: [], errorCount: 0, warningCount: 0 }
  let audio: AudioScript = {
    segments: [],
    totalMs: 0,
    targetMs: [44 * 60_000, 46 * 60_000],
    listeningQuestions: 0,
    voices: [],
  }
  let nextId = 1
  const calls: { method: string; path: string; body?: unknown }[] = []
  const renumber = () => {
    for (const part of Object.keys(FIRST_NUMBER).map(Number)) {
      let n = FIRST_NUMBER[part]!
      for (const g of exam.groups.filter((x) => x.part === part)) {
        g.questions.forEach((q, i) => {
          q.number = n++
          q.position = i
        })
      }
    }
    return structuredClone(exam)
  }
  const toGroup = (input: GroupInput, id: string): ExamGroup => ({
    id,
    part: input.part,
    setType: input.setType,
    position: 0,
    content: input.content,
    questions: input.questions.map((q) => ({
      ...q,
      id: `q${nextId++}`,
      position: 0,
      number: null,
    })),
  })
  const handler = async (
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown> => {
    calls.push({ method, path, body })
    const rest = path.replace(`/admin/exams/${exam.id}`, '')
    if (!path.startsWith(`/admin/exams/${exam.id}`))
      throw new ApiError(404, 'Không tìm thấy đề')
    if (method === 'GET' && rest === '') return renumber()
    if (method === 'GET' && rest === '/validation') return report
    if (method === 'GET' && rest === '/audio-script') return audio
    if (method === 'POST' && rest === '/groups') {
      exam.groups.push(toGroup(body as GroupInput, `g${nextId++}`))
      return renumber()
    }
    const groupMatch = rest.match(/^\/groups\/([^/]+)(\/move)?$/)
    if (groupMatch) {
      const index = exam.groups.findIndex((g) => g.id === groupMatch[1])
      if (method === 'PUT')
        exam.groups[index] = toGroup(body as GroupInput, groupMatch[1]!)
      if (method === 'DELETE') exam.groups.splice(index, 1)
      if (groupMatch[2]) {
        const { direction } = body as { direction: 'up' | 'down' }
        const target = index + (direction === 'up' ? -1 : 1)
        const [moved] = exam.groups.splice(index, 1)
        exam.groups.splice(target, 0, moved!)
      }
      return renumber()
    }
    if (method === 'POST' && rest === '/status') {
      exam.status = (body as { status: ExamDetail['status'] }).status
      return renumber()
    }
    throw new Error(`route lạ ${method} ${path}`)
  }
  return {
    calls,
    handler,
    setReport: (r: ValidationReport) => {
      report = r
    },
    setAudio: (a: AudioScript) => {
      audio = a
    },
    override: (fn: typeof handler) => {
      vi.mocked(apiRequest).mockImplementation(fn as never)
    },
  }
}

const p5 = (stem: string, id: string = crypto.randomUUID()): ExamGroup => ({
  id,
  part: 5,
  setType: 'incomplete_sentence',
  position: 0,
  content: {},
  questions: [
    {
      id: `${id}-q`,
      position: 0,
      number: null,
      stem,
      options: { A: 'a', B: 'b', C: 'c', D: 'd' },
      answer: 'A',
      difficulty: null,
      skillTag: null,
      explanationVi: null,
      extras: null,
    },
  ],
})

const baseExam = (over: Partial<ExamDetail> = {}): ExamDetail => ({
  id: 'e1',
  title: 'Đề luyện thi số 1',
  description: null,
  status: 'draft',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  publishedAt: null,
  groups: [],
  ...over,
})

function setup(
  exam: ExamDetail,
  role: UserRole = 'editor',
  path = '/admin/exams/e1',
) {
  vi.mocked(useSession).mockReturnValue({
    user: {
      id: 'u1',
      name: 'Lan',
      email: 'lan@example.vn',
      aiChatEnabled: false,
      role,
    },
    sessionId: 's1',
    sessionCreatedAt: new Date(),
    isPending: false,
    refetch: vi.fn().mockResolvedValue(undefined),
  })
  const backend = fakeBackend(exam)
  vi.mocked(apiRequest).mockImplementation(backend.handler as never)
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0 },
      mutations: { retry: false },
    },
  })
  const router = createMemoryRouter(
    [
      { path: '/admin/exams', element: <p>Danh sách đề (trang)</p> },
      { path: '/admin/exams/:examId', element: <AdminExamEditorPage /> },
    ],
    { initialEntries: [path] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { backend, router, user: userEvent.setup() }
}

type User = ReturnType<typeof userEvent.setup>

async function openPart(user: User, part: number) {
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^Part ${part}`) }),
  )
}

async function fillP5(user: ReturnType<typeof userEvent.setup>, stem: string) {
  const sheet = await screen.findByRole('dialog')
  await user.type(within(sheet).getByLabelText('Câu có chỗ trống'), stem)
  for (const [letter, text] of [
    ['A', 'read'],
    ['B', 'reads'],
    ['C', 'reading'],
    ['D', 'to read'],
  ] as const) {
    const input = within(sheet).getByLabelText(`Lựa chọn ${letter}`)
    await user.clear(input)
    await user.type(input, text)
  }
  await user.click(within(sheet).getByRole('radio', { name: 'B' }))
  return sheet
}

test('tải đề: tiêu đề, trạng thái, 7 Part và báo cáo kiểm tra', async () => {
  setup(baseExam({ groups: [p5('One _____.')] }))
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Đề luyện thi số 1' }),
  ).toBeInTheDocument()
  expect(screen.getByText('Nháp')).toBeInTheDocument()
  expect(
    screen.getByRole('progressbar', { name: 'Part 5: số câu đã có' }),
  ).toHaveAttribute('aria-valuenow', '1')
  expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(6)
  expect(
    await screen.findByText(/không có lỗi hay cảnh báo/),
  ).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Câu 101' })).toBeInTheDocument()
})

test('thêm nhóm Part 5: gửi đúng body, đóng form, báo và hiện nhóm mới', async () => {
  const { backend, user } = setup(baseExam())
  await openPart(user, 5)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await fillP5(user, 'The manager _____ every report.')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await screen.findByText('Đã thêm nhóm câu 101 vào Part 5.'),
  ).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  const post = backend.calls.find(
    (c) => c.method === 'POST' && c.path.endsWith('/groups'),
  )
  expect(post?.body).toEqual({
    part: 5,
    setType: 'incomplete_sentence',
    content: {},
    questions: [
      {
        stem: 'The manager _____ every report.',
        options: { A: 'read', B: 'reads', C: 'reading', D: 'to read' },
        answer: 'B',
        difficulty: null,
        skillTag: null,
        explanationVi: null,
        extras: null,
      },
    ],
  })
  expect(screen.getByRole('heading', { name: 'Câu 101' })).toBeInTheDocument()
})

test('form báo lỗi ngay, không gửi khi thiếu lựa chọn hoặc đáp án', async () => {
  const { backend, user } = setup(baseExam())
  await openPart(user, 5)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(sheet).findByText('Chọn đáp án đúng.'),
  ).toBeInTheDocument()
  expect(within(sheet).getAllByText('Nhập lựa chọn.')).toHaveLength(4)
  expect(backend.calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
})

test('Part 6: văn bản thiếu chỗ trống {{n}} thì báo trong form', async () => {
  const { backend, user } = setup(baseExam())
  await user.click(await screen.findByRole('button', { name: /^Part 6/ }))
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  await user.type(within(sheet).getByLabelText('Loại văn bản'), 'email')
  await user.type(
    within(sheet).getByLabelText('Nội dung'),
    'Dear team, [[1]] only one blank',
  )
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(sheet).findByText(/Đánh dấu đúng 4 chỗ trống/),
  ).toBeInTheDocument()
  expect(
    within(sheet).getAllByRole('group', { name: /^Câu hỏi \d$/ }),
  ).toHaveLength(4)
  expect(backend.calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
})

test('sửa nhóm: mở với nội dung cũ, lưu bằng PUT', async () => {
  const group = p5('Old _____.', 'g-old')
  const { backend, user } = setup(baseExam({ groups: [group] }))
  await user.click(await screen.findByRole('button', { name: 'Sửa câu 101' }))
  const sheet = await screen.findByRole('dialog')
  expect(
    within(sheet).getByRole('heading', { name: 'Sửa nhóm câu 101' }),
  ).toBeInTheDocument()
  expect(within(sheet).getByLabelText('Câu có chỗ trống')).toHaveValue(
    'Old _____.',
  )
  const optionD = within(sheet).getByLabelText('Lựa chọn D')
  await user.clear(optionD)
  await user.type(optionD, 'dd')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(await screen.findByText('Đã lưu nhóm câu 101.')).toBeInTheDocument()
  const put = backend.calls.find((c) => c.method === 'PUT')
  expect(put?.path).toBe('/admin/exams/e1/groups/g-old')
  expect((put!.body as GroupInput).questions[0]!.options.D).toBe('dd')
})

test('di chuyển và xóa nhóm (xóa cần xác nhận)', async () => {
  const { backend, user } = setup(
    baseExam({ groups: [p5('First _____.', 'g1'), p5('Second _____.', 'g2')] }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Đưa câu 102 lên' }),
  )
  expect(
    await screen.findByRole('button', { name: 'Đưa câu 101 xuống' }),
  ).toBeInTheDocument()
  expect(backend.calls.find((c) => c.path.endsWith('/move'))).toMatchObject({
    path: '/admin/exams/e1/groups/g2/move',
    body: { direction: 'up' },
  })

  await user.click(screen.getByRole('button', { name: 'Xóa câu 102' }))
  const confirm = screen.getByRole('group', { name: 'Xác nhận xóa Câu 102' })
  expect(within(confirm).getByRole('button', { name: 'Giữ lại' })).toHaveFocus()
  expect(backend.calls.some((c) => c.method === 'DELETE')).toBe(false)
  await user.click(within(confirm).getByRole('button', { name: 'Xóa' }))
  expect(await screen.findByText('Đã xóa nhóm câu 102.')).toBeInTheDocument()
  expect(backend.calls.find((c) => c.method === 'DELETE')?.path).toBe(
    '/admin/exams/e1/groups/g1',
  )
})

test('gửi duyệt: đề chuyển sang chỉ xem, không còn nút thêm/sửa', async () => {
  const { user } = setup(baseExam({ groups: [p5('One _____.')] }))
  await user.click(await screen.findByRole('button', { name: 'Gửi duyệt' }))
  expect(await screen.findByText(/Đã gửi duyệt/)).toBeInTheDocument()
  expect(screen.getByText('Chờ duyệt')).toBeInTheDocument()
  expect(
    screen.getByText(/Đề đang chờ duyệt nên chỉ xem được/),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Thêm nhóm' })).toBeNull()
  expect(screen.queryByRole('button', { name: /^Sửa/ })).toBeNull()
  // Editor không có quyền xuất bản
  expect(screen.queryByRole('button', { name: 'Xuất bản' })).toBeNull()
})

test('xuất bản bị từ chối (422): hiện báo cáo lỗi và đưa con trỏ tới mục Kiểm tra', async () => {
  const group = p5('One _____.', 'g1')
  const { backend, user } = setup(
    baseExam({ status: 'review', groups: [group] }),
    'reviewer',
  )
  const report: ValidationReport = {
    issues: [
      {
        severity: 'error',
        code: 'part_question_count',
        message: 'Part 5 cần 30 câu, hiện có 1',
        part: 5,
      },
      {
        severity: 'error',
        code: 'option_duplicate',
        message: 'Câu 101 có hai lựa chọn giống nhau',
        part: 5,
        groupId: 'g1',
        questionNumber: 101,
      },
    ],
    errorCount: 2,
    warningCount: 0,
  }
  backend.override(async (method, path, body) => {
    if (method === 'POST' && path.endsWith('/status')) {
      throw new ApiError(422, 'Đề còn lỗi, chưa xuất bản được', report)
    }
    return backend.handler(method, path, body)
  })
  await user.click(await screen.findByRole('button', { name: 'Xuất bản' }))
  expect(
    await screen.findByText(
      'Chưa xuất bản được: đề còn 2 lỗi. Xem mục Kiểm tra.',
    ),
  ).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Kiểm tra' })).toHaveFocus()
  expect(
    screen.getByText(/2 lỗi cần sửa trước khi xuất bản/),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Xem nhóm' }))
  expect(document.getElementById('group-g1')).toHaveFocus()
})

test('reviewer trả đề về nháp thì sửa lại được', async () => {
  const { user } = setup(baseExam({ status: 'review' }), 'reviewer')
  await user.click(await screen.findByRole('button', { name: 'Trả về nháp' }))
  expect(await screen.findByText(/Đã trả đề về nháp/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Thêm nhóm' })).toBeInTheDocument()
})

test('admin xóa đề sau khi xác nhận thì về danh sách', async () => {
  const { backend, router, user } = setup(baseExam(), 'admin')
  backend.override(async (method, path, body) =>
    method === 'DELETE' && path === '/admin/exams/e1'
      ? null
      : backend.handler(method, path, body),
  )
  await user.click(await screen.findByRole('button', { name: 'Xóa đề' }))
  expect(screen.getByRole('button', { name: 'Giữ lại' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }))
  expect(await screen.findByText('Danh sách đề (trang)')).toBeInTheDocument()
  expect(router.state.location.state).toEqual({ deleted: 'Đề luyện thi số 1' })
  expect(router.state.location.pathname).toBe('/admin/exams')
})

test('editor không thấy nút xóa đề', async () => {
  setup(baseExam())
  await screen.findByRole('heading', { level: 1 })
  expect(screen.queryByRole('button', { name: 'Xóa đề' })).toBeNull()
})

test('đề không tồn tại: báo và có liên kết về danh sách', async () => {
  setup(baseExam(), 'editor', '/admin/exams/khong-co')
  expect(
    await screen.findByRole('heading', { name: 'Không tìm thấy đề' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Về danh sách đề' })).toHaveAttribute(
    'href',
    '/admin/exams',
  )
})

test('đề bị người khác gửi duyệt (409) khi đang sửa: báo lỗi, tải lại đề, đóng form', async () => {
  const { backend, user } = setup(
    baseExam({ groups: [p5('One _____.', 'g1')] }),
  )
  await user.click(await screen.findByRole('button', { name: 'Sửa câu 101' }))
  const sheet = await screen.findByRole('dialog')
  let reviewNow = false
  backend.override(async (method, path, body) => {
    if (method === 'PUT') {
      reviewNow = true
      throw new ApiError(
        409,
        'Đề không ở trạng thái nháp: trả về nháp trước khi sửa',
      )
    }
    const result = await backend.handler(method, path, body)
    return reviewNow && method === 'GET' && path === '/admin/exams/e1'
      ? { ...(result as ExamDetail), status: 'review' }
      : result
  })
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await screen.findByText(/Đề đang chờ duyệt nên chỉ xem được/),
  ).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Thêm nhóm' })).toBeNull()
})

test('đóng form bằng Hủy hoặc Esc: con trỏ về nút đã mở form', async () => {
  const { user } = setup(baseExam())
  const add = await screen.findByRole('button', { name: 'Thêm nhóm' })
  await user.click(add)
  await user.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Hủy',
    }),
  )
  await vi.waitFor(() => expect(add).toHaveFocus())

  const info = screen.getByRole('button', { name: 'Sửa thông tin' })
  await user.click(info)
  await screen.findByRole('dialog')
  await user.keyboard('{Escape}')
  await vi.waitFor(() => expect(info).toHaveFocus())
})

test('lưu nhóm xong con trỏ tới nhóm vừa lưu', async () => {
  const { user } = setup(baseExam())
  await openPart(user, 5)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await fillP5(user, 'The manager _____ every report.')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText('Đã thêm nhóm câu 101 vào Part 5.')
  await vi.waitFor(() => expect(document.activeElement?.id).toMatch(/^group-/))
})

test('mở nhóm Part 7 ngoài giới hạn: không tự cắt câu, form báo số câu sai', async () => {
  const id = 'g7'
  const group: ExamGroup = {
    ...p5('x', id),
    part: 7,
    setType: 'single_passage',
    content: { passages: [{ kind: 'email', text: 'Body' }] },
    questions: [1, 2, 3, 4, 5].map((n) => ({
      ...p5(`Q${n}?`).questions[0]!,
      id: `q${n}`,
    })),
  }
  const { backend, user } = setup(baseExam({ groups: [group] }))
  await user.click(await screen.findByRole('button', { name: /^Part 7/ }))
  await user.click(screen.getByRole('button', { name: /^Sửa câu/ }))
  const sheet = await screen.findByRole('dialog')
  expect(within(sheet).getAllByLabelText('Lựa chọn A')).toHaveLength(5)
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(sheet).findByText('Bộ 1 văn bản cần 2–4 câu hỏi.'),
  ).toBeInTheDocument()
  expect(backend.calls.some((c) => c.method === 'PUT')).toBe(false)
})

test('đổi loại bộ Part 7 sang 2–3 văn bản: thêm văn bản và đủ 5 câu', async () => {
  const { user } = setup(baseExam())
  await user.click(await screen.findByRole('button', { name: /^Part 7/ }))
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  expect(within(sheet).getAllByLabelText('Lựa chọn A')).toHaveLength(2)
  await user.selectOptions(
    within(sheet).getByLabelText('Loại bộ'),
    'multiple_passages',
  )
  expect(within(sheet).getAllByLabelText('Lựa chọn A')).toHaveLength(5)
  expect(within(sheet).getAllByLabelText('Nội dung')).toHaveLength(2)
})

test('chuyển trạng thái xong con trỏ về tiêu đề đề', async () => {
  const { user } = setup(baseExam())
  await user.click(await screen.findByRole('button', { name: 'Gửi duyệt' }))
  await screen.findByText(/Đã gửi duyệt/)
  await vi.waitFor(() =>
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus(),
  )
})

async function fillOptions(
  user: User,
  scope: HTMLElement,
  label: (letter: string) => string,
  texts: string[],
) {
  for (const [i, text] of texts.entries()) {
    await user.type(within(scope).getByLabelText(label('ABCD'[i]!)), text)
  }
}

async function pickVoice(
  user: User,
  scope: HTMLElement,
  gender: string,
  accent: string,
) {
  await user.selectOptions(within(scope).getByLabelText('Giới tính'), gender)
  await user.selectOptions(within(scope).getByLabelText('Giọng'), accent)
}

test('đề trống mở ở Part 1; thêm nhóm Part 1 với ảnh và người đọc', async () => {
  const { backend, user } = setup(baseExam())
  expect(
    await screen.findByRole('heading', { name: 'Part 1: Mô tả tranh' }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  expect(within(sheet).getByLabelText('Địa chỉ ảnh')).toHaveFocus()
  expect(within(sheet).queryByLabelText('Câu hỏi')).toBeNull()
  await user.type(
    within(sheet).getByLabelText('Địa chỉ ảnh'),
    'https://example.com/p1.jpg',
  )
  await user.type(
    within(sheet).getByLabelText('Mô tả ảnh'),
    'Một người đàn ông đọc sách',
  )
  await pickVoice(
    user,
    within(sheet).getByRole('group', { name: 'Người đọc' }),
    'Nam',
    'Canada',
  )
  await fillOptions(user, sheet, (l) => `Câu mô tả ${l}`, [
    'He is reading a book.',
    'He is opening a door.',
    'He is drinking coffee.',
    'He is typing a letter.',
  ])
  await user.click(within(sheet).getByRole('radio', { name: 'A' }))
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await screen.findByText('Đã thêm nhóm câu 1 vào Part 1.'),
  ).toBeInTheDocument()
  const post = backend.calls.find((c) => c.method === 'POST')
  expect(post?.body).toMatchObject({
    part: 1,
    setType: 'photo',
    content: {
      speaker: { role: 'N', gender: 'M', accent: 'Cn' },
      image: {
        url: 'https://example.com/p1.jpg',
        source: 'own',
        altText: 'Một người đàn ông đọc sách',
      },
    },
    questions: [{ stem: '', answer: 'A' }],
  })
  expect(
    within(screen.getByRole('list', { name: 'Nhóm câu Part 1' })).getByText(
      'Tranh · Một người đàn ông đọc sách',
    ),
  ).toBeInTheDocument()
})

test('Part 2: người hỏi và đáp cùng giọng thì báo lỗi; chỉ có 3 phản hồi', async () => {
  const { backend, user } = setup(baseExam())
  await openPart(user, 2)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  expect(within(sheet).queryByLabelText('Phản hồi D')).toBeNull()
  const asker = within(sheet).getByRole('group', { name: 'Người hỏi' })
  const responder = within(sheet).getByRole('group', { name: 'Người đáp' })
  await pickVoice(user, asker, 'Nữ', 'Mỹ')
  await pickVoice(user, responder, 'Nữ', 'Mỹ')
  await user.type(
    within(sheet).getByLabelText('Câu hỏi hoặc câu nói'),
    'When does the meeting start?',
  )
  await fillOptions(user, sheet, (l) => `Phản hồi ${l}`, [
    'At ten.',
    'In room 3.',
    'Let me check the schedule.',
  ])
  await user.click(within(sheet).getByRole('radio', { name: 'C' }))
  await user.click(
    within(sheet).getByLabelText('Đáp án đúng là phản hồi gián tiếp'),
  )
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(sheet).findByText(
      'Người đáp cần khác người hỏi về giới tính hoặc giọng.',
    ),
  ).toBeInTheDocument()
  expect(backend.calls.some((c) => c.method === 'POST')).toBe(false)

  await user.selectOptions(within(responder).getByLabelText('Giọng'), 'Úc')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText('Đã thêm nhóm câu 7 vào Part 2.')
  const post = backend.calls.find((c) => c.method === 'POST')
  expect(post?.body).toMatchObject({
    setType: 'question_response',
    content: {
      speakers: [
        { role: 'Q', gender: 'W', accent: 'Am' },
        { role: 'R', gender: 'W', accent: 'Au' },
      ],
    },
    questions: [
      {
        options: {
          A: 'At ten.',
          B: 'In room 3.',
          C: 'Let me check the schedule.',
        },
        answer: 'C',
        extras: { isIndirect: true },
      },
    ],
  })
})

test('Part 3: hội thoại 3 người, kịch bản, đồ họa và câu hàm ý', async () => {
  const { backend, user } = setup(baseExam())
  await openPart(user, 3)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  await user.selectOptions(
    within(sheet).getByLabelText('Loại hội thoại'),
    'conversation_three_speakers',
  )
  const voices = [
    ['Người nói 1', 'Mỹ'],
    ['Người nói 2', 'Anh'],
    ['Người nói 3', 'Úc'],
  ] as const
  for (const [name, accent] of voices) {
    await user.selectOptions(
      within(within(sheet).getByRole('group', { name })).getByLabelText(
        'Giọng',
      ),
      accent,
    )
  }
  const lines = [
    'Can we move the launch to Friday?',
    "I'm afraid the printer is booked all week.",
    'Then let me call another shop.',
  ]
  const addTurn = () =>
    user.click(within(sheet).getByRole('button', { name: 'Thêm lượt thoại' }))
  await addTurn()
  expect(within(sheet).getByLabelText('Lượt 3: lời thoại')).toHaveFocus()
  expect(within(sheet).getByLabelText('Lượt 3: người nói')).toHaveValue('M2')
  await addTurn()
  expect(within(sheet).getByLabelText('Lượt 4: người nói')).toHaveValue('M')
  for (const [i, line] of [...lines, 'Good idea.'].entries()) {
    await user.type(
      within(sheet).getByLabelText(`Lượt ${i + 1}: lời thoại`),
      line,
    )
  }

  for (const i of [1, 2, 3]) {
    const q = within(sheet).getByRole('group', { name: `Câu hỏi ${i}` })
    await user.type(within(q).getByLabelText('Câu hỏi'), `Question ${i}?`)
    await fillOptions(user, q, (l) => `Lựa chọn ${l}`, [
      `a${i}`,
      `b${i}`,
      `c${i}`,
      `d${i}`,
    ])
    await user.click(within(q).getByRole('radio', { name: 'B' }))
  }
  const q2 = within(sheet).getByRole('group', { name: 'Câu hỏi 2' })
  const q3 = within(sheet).getByRole('group', { name: 'Câu hỏi 3' })
  await user.type(
    within(q2).getByLabelText(/Câu trích/),
    'the printer is fully booked',
  )
  await user.click(within(q3).getByLabelText('Câu hỏi dựa vào đồ họa'))
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(q2).findByText(
      'Câu trích phải có nguyên văn trong một lượt thoại.',
    ),
  ).toBeInTheDocument()
  expect(
    within(q3).getByText(/Câu đồ họa cần nhóm có đồ họa/),
  ).toBeInTheDocument()

  const quote = within(q2).getByLabelText(/Câu trích/)
  await user.clear(quote)
  await user.type(quote, 'the printer is booked all week')
  await user.click(within(sheet).getByLabelText('Có đồ họa'))
  await user.type(
    within(sheet).getByLabelText('Nội dung đồ họa'),
    'Shop | Price{enter}Lee Print | $40',
  )
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText('Đã thêm nhóm câu 32–34 vào Part 3.')
  const post = backend.calls.find((c) => c.method === 'POST')
  expect(post?.body).toMatchObject({
    part: 3,
    setType: 'conversation_three_speakers',
    content: {
      speakers: [
        { role: 'M', gender: 'M', accent: 'Am' },
        { role: 'W', gender: 'W', accent: 'Br' },
        { role: 'M2', gender: 'M', accent: 'Au' },
      ],
      script: [
        { speaker: 'M', text: lines[0] },
        { speaker: 'W', text: lines[1] },
        { speaker: 'M2', text: lines[2] },
        { speaker: 'M', text: 'Good idea.' },
      ],
      graphic: { type: 'table', text: 'Shop | Price\nLee Print | $40' },
    },
  })
  const questions = (post!.body as GroupInput).questions
  expect(questions.map((q) => q.extras)).toEqual([
    null,
    { implicationQuote: 'the printer is booked all week' },
    { isGraphic: true },
  ])
})

test('sửa nhóm Part 4: giữ extras và nguồn gốc không có trên form', async () => {
  const talk: ExamGroup = {
    id: 'g4',
    part: 4,
    setType: 'talk',
    position: 0,
    content: {
      talkType: 'announcement',
      speakers: [{ role: 'N', gender: 'W', accent: 'Au' }],
      script: [{ speaker: 'N', text: 'Attention, shoppers.' }],
      provenance: { createdBy: 'ai', model: 'm1' },
    },
    questions: [1, 2, 3].map((n) => ({
      ...p5(`Who is the speaker ${n}?`).questions[0]!,
      id: `t${n}`,
      extras: { evidence: [`${n}`] },
    })),
  }
  const { backend, user } = setup(baseExam({ groups: [talk] }))
  expect(
    await screen.findByRole('heading', { name: 'Part 4: Bài nói' }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Sửa câu 71–73' }))
  const sheet = await screen.findByRole('dialog')
  expect(
    within(sheet).getByLabelText('Loại bài nói (không bắt buộc)'),
  ).toHaveValue('announcement')
  const turn = within(sheet).getByLabelText('Lượt 1: lời thoại')
  await user.clear(turn)
  await user.type(turn, 'Attention, all shoppers.')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText(/Đã lưu nhóm câu 71–73/)
  const put = backend.calls.find((c) => c.method === 'PUT')
  expect(put?.body).toMatchObject({
    content: {
      talkType: 'announcement',
      script: [{ speaker: 'N', text: 'Attention, all shoppers.' }],
      provenance: { createdBy: 'ai', model: 'm1' },
    },
    questions: [
      { extras: { evidence: ['1'] } },
      { extras: { evidence: ['2'] } },
      { extras: { evidence: ['3'] } },
    ],
  })
})

test('đổi hội thoại 3 người về 2 người: lượt của vai bị bỏ vẫn hiện và báo lỗi; đổi mã vai thì lượt đi theo', async () => {
  const { backend, user } = setup(baseExam())
  await openPart(user, 3)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await screen.findByRole('dialog')
  const type = within(sheet).getByLabelText('Loại hội thoại')
  await user.selectOptions(type, 'conversation_three_speakers')
  await user.click(
    within(sheet).getByRole('button', { name: 'Thêm lượt thoại' }),
  )
  expect(within(sheet).getByLabelText('Lượt 3: người nói')).toHaveValue('M2')
  await user.selectOptions(type, 'conversation')
  const orphan = within(sheet).getByLabelText('Lượt 3: người nói')
  expect(orphan).toHaveValue('M2')
  expect(
    within(orphan).getByRole('option', { selected: true }),
  ).toHaveTextContent('M2 (không còn trong danh sách)')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  expect(
    await within(sheet).findByText(
      'Chọn người nói có trong danh sách người nói.',
    ),
  ).toBeInTheDocument()
  expect(backend.calls.some((c) => c.method === 'POST')).toBe(false)

  const firstRole = within(
    within(sheet).getByRole('group', { name: 'Người nói 1' }),
  ).getByLabelText('Mã vai')
  await user.type(firstRole, 'a')
  expect(within(sheet).getByLabelText('Lượt 1: người nói')).toHaveValue('Ma')
})

test('sửa nhóm cũ sai số người nói: Part 2 thiếu người đáp được thêm, Part 4 thừa người nói bỏ được', async () => {
  const p2: ExamGroup = {
    ...p5('When is it?', 'g2'),
    part: 2,
    setType: 'question_response',
    content: { speakers: [{ role: 'Q', gender: 'M', accent: 'Am' }] },
  }
  const talk: ExamGroup = {
    id: 'g4',
    part: 4,
    setType: 'talk',
    position: 0,
    content: {
      speakers: [
        { role: 'N', gender: 'W', accent: 'Au' },
        { role: 'X', gender: 'M', accent: 'Br' },
      ],
      script: [{ speaker: 'N', text: 'Attention, shoppers.' }],
      graphic: { type: 'map', text: 'A | B' },
    },
    questions: [1, 2, 3].map((n) => ({
      ...p5(`Q${n}?`).questions[0]!,
      id: `t${n}`,
    })),
  }
  const { backend, user } = setup(baseExam({ groups: [p2, talk] }))
  await openPart(user, 2)
  await user.click(screen.getByRole('button', { name: 'Sửa câu 7' }))
  let sheet = await screen.findByRole('dialog')
  expect(
    within(sheet).getByRole('group', { name: 'Người đáp' }),
  ).toBeInTheDocument()
  await user.keyboard('{Escape}')

  await openPart(user, 4)
  await user.click(screen.getByRole('button', { name: 'Sửa câu 71–73' }))
  sheet = await screen.findByRole('dialog')
  await user.click(
    within(sheet).getByRole('button', { name: 'Bỏ người nói 2' }),
  )
  expect(
    within(sheet).getByRole('group', { name: 'Người nói' }),
  ).toBeInTheDocument()
  await user.click(within(sheet).getByLabelText('Có đồ họa'))
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText(/Đã lưu nhóm câu 71–73/)
  const put = backend.calls.find((c) => c.method === 'PUT')
  const content = (put!.body as GroupInput).content
  expect(content.speakers).toEqual([{ role: 'N', gender: 'W', accent: 'Au' }])
  expect(content).not.toHaveProperty('graphic')
})

test('kịch bản audio: đề chưa có phần nghe thì báo chưa có kịch bản', async () => {
  setup(baseExam({ groups: [p5('One _____.')] }))
  expect(
    await screen.findByText(/chưa có nhóm câu phần nghe nào/),
  ).toBeInTheDocument()
})

test('kịch bản audio: thời lượng so mục tiêu, bảng giọng, đoạn theo Part', async () => {
  const { backend, user } = setup(baseExam())
  backend.setAudio({
    segments: [
      {
        kind: 'speech',
        part: 1,
        questionNumber: null,
        role: 'narrator',
        voice: 'N',
        text: 'Part 1 directions.',
        durationMs: 30_000,
      },
      {
        kind: 'speech',
        part: 1,
        questionNumber: 1,
        role: 'N',
        voice: 'W-Br',
        text: '(A) A man is reading.',
        durationMs: 3000,
      },
      {
        kind: 'silence',
        part: 1,
        questionNumber: 1,
        reason: 'after_question',
        durationMs: 5000,
      },
      {
        kind: 'speech',
        part: 3,
        questionNumber: 32,
        role: 'Woman',
        voice: 'W-Am',
        text: 'Hello there.',
        durationMs: 45 * 60_000 - 38_000,
      },
    ],
    totalMs: 45 * 60_000,
    targetMs: [44 * 60_000, 46 * 60_000],
    listeningQuestions: 100,
    voices: [
      {
        code: 'N',
        provider: 'azure',
        name: 'en-US-DavisNeural',
        locale: 'en-US',
        segments: 1,
        durationMs: 30_000,
      },
      {
        code: 'W-Br',
        provider: 'azure',
        name: 'en-GB-SoniaNeural',
        locale: 'en-GB',
        segments: 1,
        durationMs: 3000,
      },
    ],
  })
  expect(
    await screen.findByText(
      /Ước lượng 45 phút cho 100 câu nghe, nằm trong mục tiêu 44–46 phút/,
    ),
  ).toBeInTheDocument()
  const table = screen.getByRole('table', {
    name: 'Giọng đọc dùng trong kịch bản',
  })
  expect(
    within(table).getByRole('row', { name: /Nữ · Anh en-GB-SoniaNeural/ }),
  ).toBeInTheDocument()
  await user.click(screen.getByText(/^Kịch bản Part 1 · bắt đầu 0:00/))
  expect(screen.getByText('(A) A man is reading.')).toBeVisible()
  expect(screen.getByText('Khoảng lặng để trả lời, 5 giây')).toBeInTheDocument()
  expect(screen.getByText(/Nữ · Mỹ \(Woman\):/)).toBeInTheDocument()
  expect(screen.getByText('Nữ · Anh:')).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Kịch bản audio' }),
  ).toBeInTheDocument()
})

test('kịch bản audio: sửa đề thì tải lại kịch bản', async () => {
  const { backend, user } = setup(baseExam())
  await screen.findByText(/chưa có nhóm câu phần nghe nào/)
  const before = backend.calls.filter((c) =>
    c.path.endsWith('/audio-script'),
  ).length
  await openPart(user, 5)
  await user.click(screen.getByRole('button', { name: 'Thêm nhóm' }))
  const sheet = await fillP5(user, 'The manager _____ every report.')
  await user.click(within(sheet).getByRole('button', { name: 'Lưu nhóm câu' }))
  await screen.findByText('Đã thêm nhóm câu 101 vào Part 5.')
  await vi.waitFor(() =>
    expect(
      backend.calls.filter((c) => c.path.endsWith('/audio-script')).length,
    ).toBeGreaterThan(before),
  )
})
