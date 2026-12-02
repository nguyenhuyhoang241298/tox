# Đăng nhập bằng Google và liên kết an toàn (AUTH-31, AUTH-32) Implementation Plan

**Goal:** Người dùng đăng nhập/đăng ký bằng Google ở `/login` và `/register`; chỉ tự liên kết vào tài khoản TOX có sẵn
khi Google xác minh email, email TOX đã xác minh và email là `@gmail.com` hoặc có `hd`.

**Spec:** [docs/superpowers/specs/2026-12-02-dang-nhap-google-design.md](../specs/2026-12-02-dang-nhap-google-design.md)

**Tech Stack:** Better Auth 1.7.29 (`socialProviders.google`, `user.validateUserInfo`, `databaseHooks`), Express,
Vitest + supertest + PGlite; React 19, TanStack Query, Vitest + Testing Library.

## Global Constraints

- Không đưa `google` vào `trustedProviders` (Better Auth sẽ bỏ qua `email_verified`).
- Quy tắc `@gmail.com`/`hd` chỉ áp cho tự liên kết (không có `link` trong OAuth state).
- Mọi API call qua `useMutation`; nút khóa khi đang gửi và sau khi thành công (trang đang chuyển đi); test hai click.
- UI theo `docs/design/DESIGN.md`, `pnpm check:tokens` pass; logo Google là ảnh tĩnh trong `public/`.
- Không copy-paste trong `web/`: nút, divider, hook, câu báo nằm ở `shared/`, cập nhật danh sách trong `CLAUDE.md`.

## Tasks

- [x] **1. Env** — `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` trong `envConfig.ts`: bắt buộc ở production, ngoài production
  phải đủ cặp hoặc không có. Thêm vào `.env.template`, `deploy/backend.env.example`. Test trong `envConfig.test.ts`.
- [x] **2. `api/auth/google.ts`** — `googleSocialProviders`, `normalizeGoogleName`, `canAutoLinkGoogle`,
  `validateGoogleUserInfo` (đọc `getOAuthState()` để biết liên kết thủ công), `stripGoogleTokens`. Unit test.
- [x] **3. `auth.ts`** — gắn provider, `account.accountLinking` (không trusted), `updateAccountOnSignIn: false`,
  `user.validateUserInfo`, `databaseHooks.account`, `onAPIError.errorURL`, rate limit `/sign-in/social` 30/phút.
- [x] **4. Test tích hợp** `__tests__/googleSignIn.test.ts` — stub endpoint token của Google, chạy các ca ở mục 5 spec.
- [x] **5. Web shared** — `useGoogleSignIn`, `toGoogleErrorMessage`, `useOAuthError`, `GoogleSignInButton`,
  `AuthDivider`, `public/brand/google-g.svg`. Test.
- [x] **6. Trang** — `/login` và `/register` gắn nút + divider + báo lỗi callback. Test.
- [x] **7. Docs** — `docs/tasks/auth.md` (AUTH-31, 32 xong + lệch), `docs/architecture/auth.md` (mục 2.3, 2.4, 4.3, 4.4),
  `deploy/README.md` (biến Google), `DESIGN.md` (nút Google), `CLAUDE.md` (shared mới).
- [x] **8. Kiểm tra** — backend `pnpm test`, `pnpm lint`, typecheck; web `pnpm test`, `pnpm lint`, `pnpm typecheck`,
  `pnpm arch`, `pnpm check:tokens`.
