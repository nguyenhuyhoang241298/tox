import '@testing-library/jest-dom/vitest'
import { turnstileMock } from '@/shared/lib/testing/turnstile-mock'

// Widget Turnstile thật cần mạng và script của Cloudflare: mọi test dùng bản giả
vi.mock(
  '@marsidev/react-turnstile',
  () => import('@/shared/lib/testing/turnstile-mock'),
)

beforeEach(() => turnstileMock.reset())
