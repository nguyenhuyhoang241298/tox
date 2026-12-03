import { expect, test, type Page } from '@playwright/test'
import {
  addVirtualAuthenticator,
  disablePasskeyAutofill,
  expectSignedIn,
  seedE2EUser,
  signInWithPassword,
  signOut,
} from './helpers.ts'

// Kịch bản passkey của spec 2026-12-03-passkey-design mục 4.6 (AUTH-46). Mỗi test seed lại user E2E (không có
// passkey) và gắn một authenticator ảo mới, nên các test độc lập với nhau.

const NUDGE_TITLE = 'Đăng nhập nhanh hơn bằng passkey'
const NUDGE_DONE = 'Đã tạo passkey. Lần sau bạn có thể đăng nhập bằng passkey.'
const PASSKEY_SIGN_IN_FAILED =
  'Không đăng nhập được bằng passkey. Hãy thử lại hoặc dùng mật khẩu.'

test.beforeEach(async ({ page }) => {
  seedE2EUser()
  await addVirtualAuthenticator(page)
})

const nudge = (page: Page) => page.getByRole('heading', { name: NUDGE_TITLE })
const renameButtons = (page: Page) =>
  page.getByRole('button', { name: 'Đổi tên' })

async function openSecurityPage(page: Page) {
  await page.goto('/settings/security')
  await expect(page.getByText('Passkey', { exact: true })).toBeVisible()
}

/** Thêm passkey ở trang Bảo mật và chờ nó xuất hiện trong danh sách. */
async function addPasskeyOnSecurityPage(page: Page) {
  await openSecurityPage(page)
  await page.getByRole('button', { name: 'Thêm passkey' }).click()
  await expect(page.getByText('Đã thêm passkey.')).toBeVisible()
  await expect(renameButtons(page)).toHaveCount(1)
}

test('1. đăng nhập mật khẩu → lời mời → Tạo passkey → trang Bảo mật có một passkey', async ({
  page,
}) => {
  await signInWithPassword(page)
  await expect(nudge(page)).toBeVisible()

  await page.getByRole('button', { name: 'Tạo passkey' }).click()
  // Tạo xong: câu báo ngắn thay các nút, rồi lời mời tự ẩn (sau 5 giây)
  await expect(page.getByText(NUDGE_DONE)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tạo passkey' })).toBeHidden()
  await expect(nudge(page)).toBeHidden({ timeout: 10_000 })

  await openSecurityPage(page)
  await expect(renameButtons(page)).toHaveCount(1)
  await expect(page.getByText(/· Chưa dùng$/)).toBeVisible()
})

test('2. đăng xuất → Đăng nhập bằng passkey → vào trang chủ, "Dùng lần cuối" được cập nhật', async ({
  page,
}) => {
  await disablePasskeyAutofill(page)
  await signInWithPassword(page)
  await addPasskeyOnSecurityPage(page)
  await expect(page.getByText(/· Chưa dùng$/)).toBeVisible()

  await signOut(page)
  await page.getByRole('button', { name: 'Đăng nhập bằng passkey' }).click()
  await expect(page).toHaveURL('/')
  await expectSignedIn(page)

  await openSecurityPage(page)
  await expect(page.getByText(/· Dùng lần cuối vừa xong$/)).toBeVisible()
})

// Authenticator ảo của Chromium tự trả lời cả yêu cầu conditional mediation (autofill) ngay khi /login mở, không có
// danh sách gợi ý để focus ô email rồi chọn: kịch bản kiểm tra luồng `autoFill: true` → xác minh → có phiên, không
// bấm nút nào (nút "Đăng nhập bằng passkey" do kịch bản 2 kiểm tra).
test('3. đăng xuất → mở /login → autofill passkey đăng nhập luôn', async ({
  page,
}) => {
  await signInWithPassword(page)
  await addPasskeyOnSecurityPage(page)

  await signOut(page)
  await expect(page).toHaveURL('/')
  await expectSignedIn(page)
})

test('4. đổi tên rồi xóa passkey → danh sách rỗng; đăng nhập bằng passkey báo lỗi chung', async ({
  page,
}) => {
  await disablePasskeyAutofill(page)
  await signInWithPassword(page)
  await addPasskeyOnSecurityPage(page)

  await renameButtons(page).click()
  const name = page.getByLabel('Tên passkey')
  await name.fill('Laptop E2E')
  await page.getByRole('button', { name: 'Lưu' }).click()
  await expect(page.getByText('Đã đổi tên passkey.')).toBeVisible()
  await expect(page.getByText('Laptop E2E', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Xóa' }).click()
  await expect(page.getByText('Đã xóa passkey.')).toBeVisible()
  await expect(page.getByText('Chưa có passkey nào.')).toBeVisible()

  // Authenticator ảo vẫn giữ passkey nhưng server đã xóa: đăng nhập thất bại với câu báo chung
  await signOut(page)
  await page.getByRole('button', { name: 'Đăng nhập bằng passkey' }).click()
  await expect(page.getByText(PASSKEY_SIGN_IN_FAILED)).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('5. "Để sau" → tải lại trang không còn lời mời', async ({ page }) => {
  await signInWithPassword(page)
  await expect(nudge(page)).toBeVisible()

  await page.getByRole('button', { name: 'Để sau' }).click()
  await expect(nudge(page)).toBeHidden()

  await page.reload()
  await expectSignedIn(page)
  // Chờ các truy vấn của lời mời (danh sách passkey) xong rồi mới khẳng định nó không hiện
  await page.waitForLoadState('networkidle')
  await expect(nudge(page)).toBeHidden()
})
