import { envSchema } from './env'

test('empty VITE_TURNSTILE_SITE_KEY falls back to the test key instead of crashing', () => {
  expect(envSchema.parse({ VITE_TURNSTILE_SITE_KEY: '' })).toMatchObject({
    VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
  })
})

test('empty VITE_API_URL falls back to the default', () => {
  expect(envSchema.parse({ VITE_API_URL: '' }).VITE_API_URL).toBe(
    'http://localhost:8080',
  )
})

test('a configured site key is kept', () => {
  expect(
    envSchema.parse({ VITE_TURNSTILE_SITE_KEY: '0x4AAA' })
      .VITE_TURNSTILE_SITE_KEY,
  ).toBe('0x4AAA')
})

test('VITE_GOOGLE_ENABLED is off unless set to "true"', () => {
  expect(envSchema.parse({}).VITE_GOOGLE_ENABLED).toBe(false)
  expect(envSchema.parse({ VITE_GOOGLE_ENABLED: '' }).VITE_GOOGLE_ENABLED).toBe(
    false,
  )
  expect(
    envSchema.parse({ VITE_GOOGLE_ENABLED: 'true' }).VITE_GOOGLE_ENABLED,
  ).toBe(true)
  expect(
    envSchema.parse({ VITE_GOOGLE_ENABLED: 'false' }).VITE_GOOGLE_ENABLED,
  ).toBe(false)
})
