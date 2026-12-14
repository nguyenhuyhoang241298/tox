import { ApiError, apiRequest, NETWORK_ERROR_MESSAGE } from './api-request'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

test('gửi JSON kèm cookie và trả responseObject', async () => {
  fetchMock.mockResolvedValue(
    json(201, { success: true, message: 'ok', responseObject: { id: 'e1' } }),
  )
  await expect(
    apiRequest('POST', '/admin/exams', { title: 'A' }),
  ).resolves.toEqual({
    id: 'e1',
  })
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toMatch(/\/api\/v1\/admin\/exams$/)
  expect(init).toMatchObject({
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({ title: 'A' }),
  })
})

test('lỗi giữ mã, thông báo và dữ liệu của backend', async () => {
  fetchMock.mockResolvedValue(
    json(422, {
      success: false,
      message: 'Đề còn lỗi, chưa xuất bản được',
      responseObject: { errorCount: 2 },
    }),
  )
  const error = await apiRequest('POST', '/admin/exams/1/status', {}).catch(
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ApiError)
  expect(error).toMatchObject({
    status: 422,
    message: 'Đề còn lỗi, chưa xuất bản được',
    data: { errorCount: 2 },
  })
})

test('lỗi mạng và phản hồi không phải JSON có thông báo dễ hiểu', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(apiRequest('GET', '/admin/exams')).rejects.toMatchObject({
    status: 0,
    message: NETWORK_ERROR_MESSAGE,
  })
  fetchMock.mockResolvedValue(new Response('<html>502</html>', { status: 502 }))
  await expect(apiRequest('GET', '/admin/exams')).rejects.toMatchObject({
    status: 502,
    message: NETWORK_ERROR_MESSAGE,
  })
})
