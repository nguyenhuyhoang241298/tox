import { safeRedirect } from './safe-redirect'

test.each(['/history', '/tests?part=5', '/a#b', '/%2F%2Fevil.com'])(
  'keeps internal path %s',
  (path) => {
    expect(safeRedirect(path)).toBe(path)
  },
)

test.each([
  null,
  undefined,
  '',
  'history',
  '//evil.com',
  '/\\evil.com',
  'https://evil.com',
  'javascript:alert(1)',
  // Trình duyệt bỏ tab/xuống dòng trong URL, biến các dạng này thành //evil.com
  '/\t/evil.com',
  '/\n/evil.com',
  '/\r\\evil.com',
  '/\t\\evil.com',
])('falls back to / for %s', (raw) => {
  expect(safeRedirect(raw)).toBe('/')
})
