import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, type Page } from '@playwright/test'

export const API_URL = 'http://localhost:8080'
export const WEB_URL = 'http://localhost:5173'

/** User do `pnpm e2e:seed` (backend/scripts/e2e-seed.ts) tạo. */
export const E2E_EMAIL = 'e2e@tox.test'
export const E2E_NAME = 'E2E'
export const E2E_PASSWORD =
  process.env.E2E_PASSWORD || 'mat khau e2e rat dai 2026'

/**
 * Môi trường của backend khi chạy E2E (webServer và seed dùng chung). NODE_ENV=development vì mặc định của
 * envConfig là production: ngoài production Turnstile dùng secret test luôn pass, PASSKEY_RP_ID là hostname của
 * CORS_ORIGIN (localhost), không có SMTP_URL thì thư in ra log. DATABASE_URL và BETTER_AUTH_SECRET đã đặt sẵn
 * (CI) thì giữ nguyên.
 */
export const backendEnv: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: '8080',
  CORS_ORIGIN: WEB_URL,
  BETTER_AUTH_URL: API_URL,
  DATABASE_URL:
    process.env.DATABASE_URL || 'postgresql://tox:tox@127.0.0.1:5432/tox',
  BETTER_AUTH_SECRET:
    process.env.BETTER_AUTH_SECRET ||
    'e2e-secret-chi-dung-cho-e2e-khong-dung-that',
  HIBP_ENABLED: 'false',
  E2E_PASSWORD,
  // Cho phép `pnpm e2e:seed` chạy (backend/scripts/e2eSeedGuard.ts)
  E2E_SEED: '1',
}

const BACKEND_DIR = fileURLToPath(new URL('../../backend', import.meta.url))

/** Tạo lại user E2E (xóa passkey, session cũ). Gọi trước mỗi test. */
export function seedE2EUser(): void {
  execFileSync('pnpm', ['e2e:seed'], {
    cwd: BACKEND_DIR,
    env: { ...process.env, ...backendEnv },
    stdio: 'pipe',
  })
}

/**
 * Gắn authenticator ảo của Chromium (CDP WebAuthn) vào trang: như vân tay/khuôn mặt tích hợp trên máy, tự xác
 * nhận người dùng. Passkey tạo ra chỉ sống trong authenticator này (theo trang, mất khi đóng trang).
 */
export async function addVirtualAuthenticator(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send(
    'WebAuthn.addVirtualAuthenticator',
    {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  )
  return authenticatorId
}

/** Đăng nhập bằng email + mật khẩu ở /login (chờ CAPTCHA Turnstile key test tự qua) và chờ vào trang chủ. */
export async function signInWithPassword(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(E2E_EMAIL)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(E2E_PASSWORD)
  const submit = page.getByRole('button', { name: 'Đăng nhập', exact: true })
  // Nút chỉ mở khi đã có token CAPTCHA
  await expect(submit).toBeEnabled({ timeout: 30_000 })
  await submit.click()
  await expectSignedIn(page)
}

/** Đang đăng nhập: thanh bên hiện email và nút "Đăng xuất". */
export async function expectSignedIn(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible()
  await expect(page.getByText(E2E_EMAIL)).toBeVisible()
}

/** Đăng xuất bằng nút ở thanh bên rồi mở /login. */
export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeHidden()
  await page.goto('/login')
}

/**
 * Tắt autofill passkey (conditional mediation) cho các trang mở sau lời gọi này. Authenticator ảo tự trả lời cả yêu
 * cầu autofill ngay khi /login mở, nên kịch bản kiểm tra nút "Đăng nhập bằng passkey" phải tắt nó để chắc chắn
 * đi qua nút (và để passkey đã xóa ở server không bị autofill thử lại liên tục).
 */
export async function disablePasskeyAutofill(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (window.PublicKeyCredential) {
      window.PublicKeyCredential.isConditionalMediationAvailable = async () =>
        false
    }
  })
}
