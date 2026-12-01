import { safeRedirect } from './safe-redirect'

test.each(['/history', '/tests?part=5', '/a#b'])(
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
])('falls back to / for %s', (raw) => {
  expect(safeRedirect(raw)).toBe('/')
})
