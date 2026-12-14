import { env } from '@/shared/config'

/**
 * Lỗi từ API `/api/v1/*` (trừ /auth): giữ mã HTTP, thông báo tiếng Việt của backend và `responseObject` (ví dụ báo
 * cáo kiểm tra đề khi xuất bản trả 422).
 */
export class ApiError extends Error {
  readonly status: number
  readonly data: unknown

  constructor(status: number, message: string, data: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

/** Lỗi mạng hoặc phản hồi không phải JSON (proxy, máy chủ sập). */
export const NETWORK_ERROR_MESSAGE =
  'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

/**
 * Gọi API backend kèm cookie phiên, gửi/nhận JSON theo dạng `ServiceResponse`
 * (`{ success, message, responseObject, statusCode }`). Thành công trả `responseObject`; lỗi ném `ApiError`.
 */
export async function apiRequest<T>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${env.VITE_API_URL}/api/v1${path}`, {
      method,
      credentials: 'include',
      headers:
        body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, NETWORK_ERROR_MESSAGE)
  }
  let payload: { success?: boolean; message?: string; responseObject?: unknown }
  try {
    payload = await res.json()
  } catch {
    throw new ApiError(res.status, NETWORK_ERROR_MESSAGE)
  }
  if (!res.ok || payload.success === false) {
    throw new ApiError(
      res.status,
      payload.message || NETWORK_ERROR_MESSAGE,
      payload.responseObject ?? null,
    )
  }
  return payload.responseObject as T
}
