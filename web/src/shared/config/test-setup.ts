import '@testing-library/jest-dom/vitest'
import { turnstileMock } from './turnstile-mock'

// Widget Turnstile thật cần mạng và script của Cloudflare: mọi test dùng bản giả
vi.mock('@marsidev/react-turnstile', () => import('./turnstile-mock'))

beforeEach(() => turnstileMock.reset())
