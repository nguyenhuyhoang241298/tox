import { signUpSchema } from './schema'

const valid = { name: 'Lan', password: 'mật khẩu của tôi dài' }

test('trims the email before validating', () => {
  const parsed = signUpSchema.parse({ ...valid, email: ' lan@example.com ' })
  expect(parsed.email).toBe('lan@example.com')
})

test('rejects an invalid email', () => {
  const result = signUpSchema.safeParse({ ...valid, email: 'lan@' })
  expect(result.success).toBe(false)
})
