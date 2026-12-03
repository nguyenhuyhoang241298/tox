import { defineConfig, devices } from '@playwright/test'
import { API_URL, backendEnv, WEB_URL } from './e2e/helpers.ts'

// E2E (AUTH-46): backend + bản build của web (vite preview) trên PostgreSQL thật.
// Trước khi chạy: Postgres (backend/compose.dev.yaml), `pnpm db:migrate` và `pnpm e2e:seed` trong backend/.
// Mỗi test tự seed lại user E2E (xem e2e/helpers.ts), nên các test chạy tuần tự.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  use: {
    baseURL: WEB_URL,
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Không dùng start:dev (--watch): E2E không cần tự tải lại
      command: 'pnpm --dir ../backend exec tsx src/index.ts',
      url: `${API_URL}/api/v1/health-check`,
      env: backendEnv,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'pnpm build && pnpm preview --port 5173 --strictPort',
      url: WEB_URL,
      env: { VITE_API_URL: API_URL },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
})
