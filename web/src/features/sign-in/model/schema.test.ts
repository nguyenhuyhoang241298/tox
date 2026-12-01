import { signInSchema } from './schema'

function errorsOf(input: { email: string; password: string }) {
  const result = signInSchema.safeParse(input)
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((i) => [String(i.path[0]), i.message]),
      )
}

test('trims the email but keeps its case for the server to normalise', () => {
  const parsed = signInSchema.parse({
    email: ' Lan@Example.com ',
    password: 'x',
  })
  expect(parsed.email).toBe('Lan@Example.com')
})

test('empty fields get their own messages', () => {
  expect(errorsOf({ email: '', password: '' })).toEqual({
    email: 'Email không hợp lệ',
    password: 'Vui lòng nhập mật khẩu',
  })
})

test('a short password is left for the server to judge', () => {
  expect(errorsOf({ email: 'lan@example.com', password: 'ngắn' })).toEqual({})
})

test('spaces around the password are kept', () => {
  const parsed = signInSchema.parse({
    email: 'lan@example.com',
    password: ' có dấu cách ',
  })
  expect(parsed.password).toBe(' có dấu cách ')
})
