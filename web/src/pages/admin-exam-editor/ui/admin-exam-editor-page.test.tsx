import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type {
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
  await user.click(await screen.findByRole('button', { name: 'Thêm nhóm' }))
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
  await user.click(await screen.findByRole('button', { name: 'Thêm nhóm' }))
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
  await user.click(await screen.findByRole('button', { name: 'Thêm nhóm' }))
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
