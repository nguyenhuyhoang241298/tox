import '@testing-library/jest-dom/vitest'
import { turnstileMock } from '@/shared/lib/testing/turnstile-mock'

// Widget Turnstile thật cần mạng và script của Cloudflare: mọi test dùng bản giả
vi.mock(
  '@marsidev/react-turnstile',
  () => import('@/shared/lib/testing/turnstile-mock'),
)

beforeEach(() => turnstileMock.reset())

// jsdom không có matchMedia; useIsMobile (sidebar) cần nó. Mặc định là desktop.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}
