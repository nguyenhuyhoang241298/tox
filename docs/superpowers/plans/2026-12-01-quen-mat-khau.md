# Quên mật khẩu (AUTH-17) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người quên mật khẩu nhập email ở `/forgot-password`, nhận link `#token` hạn 30 phút dùng một lần, đặt mật khẩu mới ở `/reset-password`; xong thì mọi phiên bị thu hồi, email coi như đã xác minh, có email báo "mật khẩu đã thay đổi".

**Architecture:** Backend dùng `POST /request-password-reset` và `POST /reset-password` có sẵn của Better Auth 1.7.29, thêm cấu hình (`sendResetPassword`, `onPasswordReset`, `revokeSessionsOnPasswordReset`, `storeIdentifier`, rate limit) và nhánh mới trong before hook (giới hạn theo email, chính sách mật khẩu). Route GET chuyển hướng của Better Auth bị chặn bằng route Express. Web thêm hai slice `features/forgot-password`, `features/reset-password` theo khuôn `features/sign-in`, hai trang và link ở `/login`.

**Tech Stack:** Better Auth 1.7.29, Express, Drizzle (PostgreSQL), React Email, Vitest + Supertest + PGlite (backend); React 19, react-router, react-hook-form, zod, TanStack Query, Testing Library (web).

**Spec:** `docs/superpowers/specs/2026-12-01-quen-mat-khau-design.md`

## Global Constraints

- Token: hạn **1800 giây**; link `${env.CORS_ORIGIN}/reset-password#token=<token>`; không bao giờ dùng `url` mà Better Auth truyền vào `sendResetPassword`, không đọc header `Host`.
- Rate limit theo IP: `"/request-password-reset": { window: 3600, max: 10 }`, `"/reset-password": { window: 900, max: 10 }`.
- Giới hạn theo email: **3 lần / 3600 giây** mỗi email (trim + lowercase); vượt thì trả **200 cùng body** như Better Auth, không tạo token, không gửi thư.
- Body thành công của `/request-password-reset` (giữ nguyên của Better Auth): `{ status: true, message: "If this email exists in our system, check your email for the reset link" }`.
- Mã lỗi chính sách mật khẩu giống đăng ký: `PASSWORD_TOO_COMMON`, `PASSWORD_CONTAINS_BLOCKED_WORD`, `PASSWORD_MATCHES_EMAIL`, `PASSWORD_COMPROMISED` (HIBP chỉ khi `env.HIBP_ENABLED`).
- Ghi DB ngoài Better Auth thì dùng Drizzle, kèm comment "databaseHooks không chạy" như `hooks.ts`/`verifyEmailPlugin.ts`.
- Email: tiếng Việt, có HTML + text, dùng `Layout`, `Text`, `greetingName` có sẵn; không đặt token/tên trong tiêu đề. Tiêu đề: `Đặt lại mật khẩu TOX` và `Mật khẩu TOX của bạn vừa được thay đổi`. Thư "đã thay đổi" **không** có dòng liên hệ.
- Web: theo `docs/design/DESIGN.md`, chỉ semantic token, dùng `shared/ui`; `pnpm check:tokens`, `pnpm arch`, `pnpm lint`, `pnpm typecheck` pass. Mọi lời gọi API qua `useMutation`; nút khóa bằng `isSubmitting || mutation.isPending`, có nhãn đang chạy, có test hai `fireEvent.click` liền chỉ gửi 1 request. 429 dùng `RATE_LIMITED_MESSAGE`. Không copy-paste: phần dùng lần hai chuyển vào `shared/`.
- Copy web cố định:
  - Sau khi gửi email: `Nếu email này có tài khoản TOX, chúng tôi đã gửi link đặt lại mật khẩu. Link hết hạn sau 30 phút.`
  - Token hỏng/hết hạn: `Link đặt lại đã hết hạn hoặc đã được dùng.` + nút `Xin link mới`
  - Không có token: `Link không hợp lệ.` + nút `Xin link mới`
  - Thành công: `Đã đặt mật khẩu mới. Mọi thiết bị đã được đăng xuất.` + nút `Đăng nhập`
  - Nút: `Gửi link đặt lại` / `Đang gửi…`; `Đặt mật khẩu mới` / `Đang lưu…`; link ở `/login`: `Quên mật khẩu?`
- Comment code tiếng Việt; commit message tiếng Việt, kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Lệnh: backend `cd backend && pnpm test <file>` và `pnpm check`; web `cd web && pnpm test <file>`.

## Review Focus

1. **Mật khẩu mới vi phạm chính sách** phải trả 400 mà **không tiêu token**: người dùng sửa mật khẩu rồi gửi lại cùng link vẫn được. → test ở Task 4.
2. **Đăng ký lại chen giữa** lúc đặt lại và lúc đánh dấu đã xác minh: không được đánh dấu khi mật khẩu đang lưu không còn là mật khẩu vừa đặt. → test ở Task 5.
3. **Email viết hoa / có khoảng trắng** (`" Lan@Example.com "`) phải tính chung bộ đếm với `lan@example.com` và vẫn nhận link. → test ở Task 3 (bộ đếm) và Task 6 (schema trim).
4. **Hai lần xin link sát nhau**: link của lần sau dùng được; link lần trước hết hiệu lực. → test ở Task 3.
5. **Người đang đăng nhập tài khoản khác mở link đặt lại**: trang không đá về `/`, đặt lại được, thấy màn hình thành công. → test ở Task 7.

---

### Task 1: Backend: thư đặt lại mật khẩu và thư "mật khẩu đã thay đổi"

**Files:**
- Create: `backend/src/emails/ResetPassword.tsx`, `backend/src/emails/PasswordChanged.tsx`
- Modify: `backend/src/api/auth/emails.tsx`
- Test: `backend/src/emails/__tests__/emails.test.ts`

**Interfaces:**
- Produces (trong `api/auth/emails.tsx`):
  - `buildResetPasswordUrl(token: string): string` → `${env.CORS_ORIGIN}/reset-password#token=${token}`
  - `resetPasswordMessage(user: MailUser, url: string): Promise<MailMessage>`
  - `passwordChangedMessage(user: MailUser): Promise<MailMessage>`; link trong thư là `${env.CORS_ORIGIN}/forgot-password`

- [ ] **Step 1: Viết test thất bại** trong `emails.test.ts`:
  - `thư đặt lại có link nguyên vẹn trong html, trên một dòng trong text`: `subject === "Đặt lại mật khẩu TOX"`, `html` chứa `href="${url}"` (dùng `url` dài 32 ký tự `#token=`), text có dòng chứa `url`, text chứa `30 phút` và `Chào An`.
  - `thư đặt lại có câu bỏ qua nếu không yêu cầu`: text chứa `mật khẩu của bạn không thay đổi`.
  - `thư đã thay đổi có link quên mật khẩu, không có token, không có liên hệ`: `subject === "Mật khẩu TOX của bạn vừa được thay đổi"`, html chứa `href="http://localhost:5173/forgot-password"`, text chứa `đăng xuất`, text không chứa `#token` và `liên hệ`.
  - Thêm hai message mới vào `it.each` "tên giống link": tên `An https://evil.test` → `Chào bạn,`, không có `evil`.
- [ ] **Step 2: Chạy** `pnpm test src/emails/__tests__/emails.test.ts`. Kỳ vọng: FAIL (`resetPasswordMessage` không tồn tại).
- [ ] **Step 3: Viết hai template** theo khuôn `VerifyEmail.tsx` (nút trỏ `url`) và `SignupAttempt.tsx`, cùng ba hàm trên trong `emails.tsx`. Câu trung tính "đặt mật khẩu mới" để dùng được cho cả tài khoản chưa có mật khẩu.
- [ ] **Step 4: Chạy lại.** Kỳ vọng: PASS.
- [ ] **Step 5: Commit** `Auth: thư đặt lại mật khẩu và thư báo mật khẩu đã đổi`.

### Task 2: Backend: bật đặt lại mật khẩu, chặn GET, băm token, rate limit IP

**Files:**
- Create: `backend/src/api/auth/resetPassword.ts`
- Modify: `backend/src/api/auth/auth.ts`, `backend/src/server.ts`, `backend/src/api/auth/__tests__/helpers.ts`
- Test: `backend/src/api/auth/__tests__/resetPassword.test.ts`

**Interfaces:**
- Consumes: Task 1 `buildResetPasswordUrl`, `resetPasswordMessage`.
- Produces (trong `resetPassword.ts`):
  - `RESET_PASSWORD_PREFIX = "reset-password:"`, `RESET_PASSWORD_EXPIRES_IN = 1800`
  - `hashResetIdentifier(identifier: string): Promise<string>` → `"reset-password:" + base64url(sha256(identifier))` (không padding; dùng `createHash` của `@better-auth/utils/hash` + `base64Url` như `verification-token-storage.mjs`)
  - `sendResetPasswordEmail({ user, token }: { user: { id: string; email: string; name: string }; token: string }): Promise<void>`: Task 2 chỉ gửi thư bằng `sendInBackground`; Task 3 bổ sung phần xóa token cũ.
- Produces (trong `helpers.ts`): `REQUEST_RESET = "/api/v1/auth/request-password-reset"`, `RESET = "/api/v1/auth/reset-password"`, `RESET_LINK = /http:\/\/localhost:5173\/reset-password#token=([\w-]+)/`, `requestReset(ip, email)`, `resetPassword(ip, body: { token: string; newPassword: string })`, `latestResetToken(send, email, count = 1): Promise<string>` (đợi bằng `vi.waitFor` như `latestToken` trong `verifyEmail.test.ts`).

- [ ] **Step 1: Viết test thất bại** `resetPassword.test.ts` (khuôn `verifyEmail.test.ts`: mock `@/db`, `warmUpServer`, spy `mailer.send`). Mỗi test dùng IP và email riêng. Tạo user đã xác minh bằng `signUp` + `markVerified`.
  - `email có và không có tài khoản trả cùng status và body`: hai response `200`, `body` bằng nhau.
  - `link trong thư đúng dạng và token không lưu rõ trong DB`: thư khớp `RESET_LINK`; bảng `verification` không có dòng nào `identifier` chứa token; có đúng một dòng `identifier` bắt đầu bằng `reset-password:`.
  - `đặt lại xong đăng nhập bằng mật khẩu mới, không bằng mật khẩu cũ, không có cookie session`: reset 200, `set-cookie` không chứa `session_token=`; `signIn` mật khẩu mới 200, mật khẩu cũ 401.
  - `đặt lại thu hồi mọi phiên cũ`: lấy cookie từ `signIn` trước; sau reset, `GET /api/v1/auth/get-session` với cookie đó trả body `null`.
  - `token dùng lần hai trả INVALID_TOKEN`: lần 2 → 400, `body.code === "INVALID_TOKEN"`.
  - `token hết hạn trả INVALID_TOKEN`: đặt `expiresAt` của dòng `verification` về quá khứ bằng Drizzle rồi reset → 400 `INVALID_TOKEN`.
  - `tài khoản chưa có mật khẩu đặt được mật khẩu lần đầu`: tạo user (đã xác minh) bằng `internalAdapter.createUser` không tạo account credential; reset xong `signIn` 200.
  - `GET reset-password/:token trả 404`: `request(app).get("/api/v1/auth/reset-password/abc?callbackURL=/")` → 404.
  - `IP xin link lần thứ 11 trong giờ bị 429`: 10 email khác nhau → 200, lần 11 → 429.
- [ ] **Step 2: Chạy** `pnpm test src/api/auth/__tests__/resetPassword.test.ts`. Kỳ vọng: FAIL (chưa cấu hình `sendResetPassword`).
- [ ] **Step 3: Cấu hình `auth.ts`:** trong `emailAndPassword` thêm `resetPasswordTokenExpiresIn: RESET_PASSWORD_EXPIRES_IN`, `revokeSessionsOnPasswordReset: true`, `sendResetPassword: ({ user, token }) => sendResetPasswordEmail({ user, token })`. Thêm `verification: { storeIdentifier: { default: "plain", overrides: { [RESET_PASSWORD_PREFIX]: { hash: hashResetIdentifier } } } }` và hai rule IP vào `rateLimit.customRules`.
- [ ] **Step 4: Chặn GET trong `server.ts`:** thêm `app.get("/api/v1/auth/reset-password/:token", (_req, res) => { res.sendStatus(404) })` **trước** `app.all("/api/v1/auth/*splat", …)`, kèm comment: Better Auth so `disabledPaths` theo nguyên chuỗi nên không tắt được đường có tham số; link của TOX trỏ thẳng về web.
- [ ] **Step 5: Chạy lại.** Kỳ vọng: PASS; chạy cả `pnpm test` để chắc test cũ vẫn pass.
- [ ] **Step 6: Commit** `Auth: bật đặt lại mật khẩu (token băm, 30 phút, thu hồi phiên), chặn GET chuyển hướng`.

### Task 3: Backend: xóa link cũ, giới hạn theo email

**Files:**
- Create: `backend/src/api/auth/emailLimiter.ts`
- Modify: `backend/src/api/auth/resetPassword.ts`, `backend/src/api/auth/hooks.ts`, `backend/src/api/auth/auth.ts`
- Test: `backend/src/api/auth/__tests__/emailLimiter.test.ts`, `resetPassword.test.ts`

**Interfaces:**
- Produces:
  - `createEmailLimiter({ max, windowMs, now = Date.now }: { max: number; windowMs: number; now?: () => number }): { allow(email: string): boolean }`: chuẩn hóa `email.trim().toLowerCase()`, giữ mốc thời gian theo email trong `Map`, bỏ mốc quá `windowMs` mỗi lần gọi; xóa khóa rỗng để Map không phình.
  - `resetRequestLimiter = createEmailLimiter({ max: 3, windowMs: 3_600_000 })` (trong `resetPassword.ts`)
  - `authBeforeHook` (trong `hooks.ts`): **một** `createAuthMiddleware` phân nhánh theo `ctx.path`: `/sign-up/email` → logic hiện có của `signUpBeforeHook` (chuyển thành hàm thường); `/request-password-reset` → `beforeRequestReset(ctx)`; `/reset-password` → Task 4. `auth.ts` dùng `hooks: { before: authBeforeHook, after: signUpAfterHook }`.
  - `deleteOlderResetTokens(userId: string, currentIdentifier: string): Promise<void>` (trong `resetPassword.ts`)

- [ ] **Step 1: Viết test thất bại.**
  - `emailLimiter.test.ts`: `cho 3 lần rồi chặn lần 4`; `" Lan@Example.com "` và `"lan@example.com"` chung bộ đếm; `qua cửa sổ thì cho lại` (dùng `now` giả tăng `windowMs + 1`).
  - `resetPassword.test.ts`:
    - `cùng email lần 4 trong giờ vẫn trả 200 cùng body nhưng không gửi thư`: sau 4 lần xin link (IP khác nhau) chỉ có 3 thư `RESET_LINK` và body lần 4 bằng body lần 1.
    - `xin link hai lần: link 1 hết hiệu lực, link 2 dùng được`: link 1 → 400 `INVALID_TOKEN`; link 2 → 200.
- [ ] **Step 2: Chạy** hai file test. Kỳ vọng: FAIL.
- [ ] **Step 3: Viết `createEmailLimiter`.**
- [ ] **Step 4: `beforeRequestReset`:** nếu `ctx.body.email` là chuỗi và `!resetRequestLimiter.allow(email)` thì log warn (không ghi email đầy đủ) và `return ctx.json({ status: true, message: <body cố định ở Global Constraints> })` (Better Auth trả nguyên response này, không vào endpoint). Không ghi DB.
- [ ] **Step 5: `deleteOlderResetTokens`:** tìm `createdAt` của dòng có `identifier = currentIdentifier`; xóa các dòng `value = userId`, `identifier LIKE 'reset-password:%'`, `createdAt <` mốc đó. `sendResetPasswordEmail` gọi `hashResetIdentifier(RESET_PASSWORD_PREFIX + token)` rồi chạy hàm này **không await** (`void …catch(log)`), cùng lúc gửi thư.
- [ ] **Step 6: Chạy lại.** Kỳ vọng: PASS; `pnpm test` toàn bộ vẫn pass (đăng ký qua `authBeforeHook`).
- [ ] **Step 7: Commit** `Auth: giới hạn xin link theo email, xin link mới thì link cũ hết hiệu lực`.

### Task 4: Backend: chính sách mật khẩu cho mật khẩu mới

**Files:**
- Modify: `backend/src/api/auth/password.ts`, `backend/src/api/auth/hooks.ts`, `backend/src/api/auth/resetPassword.ts`
- Test: `resetPassword.test.ts`, `signUp.test.ts` (chỉ chạy lại)

**Interfaces:**
- Produces:
  - `assertPasswordAllowed(password: string, email: string): Promise<void>` (trong `password.ts`): ném `APIError("BAD_REQUEST", { code, message })` giống hệt sign-up hiện tại (policy rồi HIBP nếu `env.HIBP_ENABLED`). Sign-up đổi sang gọi hàm này.
  - `beforeResetPassword(ctx)`: nếu `token` và `newPassword` là chuỗi, độ dài 12–128: `ctx.context.internalAdapter.findVerificationValue(RESET_PASSWORD_PREFIX + token)`; không có hoặc hết hạn thì `return` (endpoint trả `INVALID_TOKEN`); có thì `findUserById(value)` → `assertPasswordAllowed(newPassword, user.email)`; qua thì `pendingResetPasswords.set(ctx.request, newPassword)` (chỉ khi `ctx.request` có).
  - `pendingResetPasswords: WeakMap<Request, string>` (export từ `resetPassword.ts`, Task 5 dùng).

- [ ] **Step 1: Viết test thất bại** trong `resetPassword.test.ts`:
  - `mật khẩu mới chứa "tox" trả PASSWORD_CONTAINS_BLOCKED_WORD và token vẫn dùng được`: reset với `"mat khau tox rat dai"` → 400 + mã; reset lại cùng token với mật khẩu hợp lệ → 200.
  - `mật khẩu mới trùng email trả PASSWORD_MATCHES_EMAIL`.
- [ ] **Step 2: Chạy.** Kỳ vọng: FAIL (hiện trả 200).
- [ ] **Step 3: Tách `assertPasswordAllowed`, viết `beforeResetPassword`, nối nhánh `/reset-password` trong `authBeforeHook`.**
- [ ] **Step 4: Chạy** `resetPassword.test.ts` và `signUp.test.ts`. Kỳ vọng: PASS.
- [ ] **Step 5: Commit** `Auth: áp chính sách mật khẩu và HIBP cho mật khẩu đặt lại`.

### Task 5: Backend: đánh dấu đã xác minh và gửi thư "đã thay đổi"

**Files:**
- Modify: `backend/src/api/auth/resetPassword.ts`, `backend/src/api/auth/auth.ts`
- Test: `resetPassword.test.ts`

**Interfaces:**
- Consumes: `pendingResetPasswords` (Task 4), `passwordChangedMessage` (Task 1), `verifyPassword` (`password.ts`).
- Produces:
  - `markVerifiedAfterReset(userId: string, newPassword: string): Promise<"verified" | "already" | "changed">`: transaction Drizzle, `SELECT emailVerified FROM user … FOR UPDATE`; đã xác minh → `"already"`; lấy `account.password` (credential) và `verifyPassword({ hash, password: newPassword })`; sai/không có → `"changed"` (log warn); đúng → `UPDATE user SET email_verified = true` → `"verified"`.
  - `onPasswordReset({ user }, request)`: gửi `passwordChangedMessage(user)` bằng `sendInBackground`; nếu `!user.emailVerified` và `request` có trong `pendingResetPasswords` thì `await markVerifiedAfterReset(…)`, lỗi thì log error (không ném); xóa khỏi WeakMap.

- [ ] **Step 1: Viết test thất bại:**
  - `tài khoản chưa xác minh đặt lại xong thì đã xác minh và đăng nhập được`: `signUp` (không `markVerified`), xin link, reset → `isEmailVerified` true, `signIn` 200.
  - `đặt lại gửi thư mật khẩu đã thay đổi`: có thư `subject === "Mật khẩu TOX của bạn vừa được thay đổi"` tới email đó.
  - `markVerifiedAfterReset trả "changed" và không đánh dấu khi mật khẩu đang lưu đã bị thay`: tạo user chưa xác minh, ghi `account.password = await hashPassword("mat khau ke khac dai")`, gọi `markVerifiedAfterReset(id, "mat khau chu that dai")` → `"changed"`, `isEmailVerified` false.
- [ ] **Step 2: Chạy.** Kỳ vọng: FAIL.
- [ ] **Step 3: Viết hai hàm, gắn `onPasswordReset` trong `auth.ts`.**
- [ ] **Step 4: Chạy lại** + `pnpm test` toàn bộ + `pnpm check`. Kỳ vọng: PASS, không lỗi biome.
- [ ] **Step 5: Commit** `Auth: đặt lại mật khẩu thì xác minh email (khóa dòng, so mật khẩu), gửi thư báo đã đổi`.

### Task 6: Web: dùng chung phần mật khẩu, trang quên mật khẩu, link ở /login

**Files:**
- Move: `web/src/features/sign-up/lib/password-strength.ts` → `web/src/shared/lib/password-strength.ts`; `web/src/features/sign-up/ui/password-strength-meter.tsx` (+ test) → `web/src/shared/ui/password-strength-meter.tsx`
- Create: `web/src/shared/lib/password.ts`; `web/src/features/forgot-password/{index.ts, model/schema.ts, model/use-request-password-reset.ts, ui/forgot-password-form.tsx, ui/forgot-password-form.test.tsx}`; `web/src/pages/forgot-password/{index.ts, ui/forgot-password-page.tsx}`
- Modify: `web/src/features/sign-up/model/{errors.ts, schema.ts}`, `web/src/features/sign-up/ui/sign-up-form.tsx`, `web/src/shared/lib/index.ts`, `web/src/shared/ui/index.ts`, `web/src/shared/config/routes.ts`, `web/src/app/router.tsx`, `web/src/features/sign-in/ui/sign-in-form.tsx` (+ test)

**Interfaces:**
- Produces:
  - `shared/lib/password.ts`: `newPasswordSchema` (`z.string().min(12, 'Mật khẩu cần ít nhất 12 ký tự').max(128, 'Mật khẩu tối đa 128 ký tự')`), `PASSWORD_ERROR_MESSAGES: Partial<Record<string, string>>` (các mục `PASSWORD_*` lấy nguyên câu từ `features/sign-up/model/errors.ts`). Sign-up dùng lại cả hai.
  - `shared/ui`: `PasswordStrengthMeter({ password }: { password: string })`.
  - `ROUTES.forgotPassword = '/forgot-password'`, `ROUTES.resetPassword = '/reset-password'`.
  - `useRequestPasswordReset(): UseMutationResult<void, AuthApiError, string>` → `authClient.requestPasswordReset({ email })` + `throwIfAuthError`.
  - `ForgotPasswordForm` (không prop).

- [ ] **Step 1: Chuyển code dùng chung** (strength meter, schema, bảng lỗi mật khẩu). Chạy `pnpm test src/features/sign-up src/shared`. Kỳ vọng: PASS (không đổi hành vi). Commit `Web: chuyển thanh đo độ mạnh và quy tắc mật khẩu sang shared`.
- [ ] **Step 2: Viết test thất bại** `forgot-password-form.test.tsx` (mock `authClient.requestPasswordReset`, khuôn `sign-in-form.test.tsx`):
  - `gửi email đã trim và hiện thông điệp chung`: gõ `" lan@example.com "` → gọi với `{ email: 'lan@example.com' }`; thấy câu "Nếu email này có tài khoản TOX…" và link `Quay lại đăng nhập`.
  - `email sai định dạng không gọi API`: thấy `Email không hợp lệ`.
  - `429 hiện RATE_LIMITED_MESSAGE`, `lỗi khác hiện câu lỗi chung và cho gửi lại`.
  - `bấm 2 lần chỉ gửi 1 request`: hai `fireEvent.click`, nút `Đang gửi…` disabled, `toHaveBeenCalledTimes(1)`.
  - Trong `sign-in-form.test.tsx`: `có link Quên mật khẩu? tới /forgot-password`.
- [ ] **Step 3: Chạy.** Kỳ vọng: FAIL.
- [ ] **Step 4: Viết slice, trang (khung giống `login-page.tsx`, bọc `GuestOnly` trong router), route, thay TODO bằng link `Quên mật khẩu?` (`Button asChild variant="link"`).** Màn hình sau khi gửi đưa focus về tiêu đề như `SignUpSuccess`.
- [ ] **Step 5: Chạy** `pnpm test && pnpm typecheck && pnpm lint && pnpm arch && pnpm check:tokens`. Kỳ vọng: tất cả pass.
- [ ] **Step 6: Commit** `Web: trang quên mật khẩu, link Quên mật khẩu? ở đăng nhập`.

### Task 7: Web: trang đặt lại mật khẩu

**Files:**
- Create: `web/src/features/reset-password/{index.ts, model/schema.ts, model/errors.ts, model/errors.test.ts, model/use-reset-password.ts, ui/reset-password-form.tsx, ui/reset-password-form.test.tsx}`; `web/src/pages/reset-password/{index.ts, ui/reset-password-page.tsx, ui/reset-password-page.test.tsx}`
- Modify: `web/src/app/router.tsx`

**Interfaces:**
- Consumes: `newPasswordSchema`, `PASSWORD_ERROR_MESSAGES`, `PasswordStrengthMeter` (Task 6), `ROUTES.forgotPassword`, `ROUTES.login`.
- Produces:
  - `useResetPassword(): UseMutationResult<void, AuthApiError, { token: string; newPassword: string }>` → `authClient.resetPassword` + `throwIfAuthError`.
  - `toResetPasswordError(err: unknown): { kind: 'token' } | { kind: 'field'; message: string } | { kind: 'form'; message: string }`: `INVALID_TOKEN` → `token`; mã trong `PASSWORD_ERROR_MESSAGES` → `field`; 429 → `form` + `RATE_LIMITED_MESSAGE`; còn lại → `form` + `Không đặt được mật khẩu. Vui lòng thử lại.`
  - `ResetPasswordForm({ token }: { token: string })`; trang đọc token từ hash một lần rồi `history.replaceState` (giống `verify-email-page.tsx`).

- [ ] **Step 1: Viết test thất bại:**
  - `errors.test.ts`: ba nhánh trên.
  - `reset-password-page.test.tsx`: `đọc token từ hash, truyền đi và xóa hash` (gọi `resetPassword` với `{ token: 'abc', newPassword }`, `location.hash === ''`); `không có token thì hiện Link không hợp lệ và nút Xin link mới tới /forgot-password`; `đang đăng nhập vẫn xem được trang` (mock `useSession` có user; trang vẫn hiện form).
  - `reset-password-form.test.tsx`: `mật khẩu 11 ký tự không gọi API`; `INVALID_TOKEN hiện Link đặt lại đã hết hạn hoặc đã được dùng và Xin link mới`; `PASSWORD_COMPROMISED hiện câu ở ô mật khẩu`; `thành công gọi refetch session và hiện màn hình thành công có nút Đăng nhập tới /login`; `bấm 2 lần chỉ gửi 1 request` (`Đang lưu…`).
- [ ] **Step 2: Chạy.** Kỳ vọng: FAIL.
- [ ] **Step 3: Viết slice và trang.** Ô `PasswordInput` nhãn `Mật khẩu mới`, `autoComplete="new-password"`, kèm `PasswordStrengthMeter`. Route `ROUTES.resetPassword` **không** bọc `GuestOnly`. Đổi màn hình thì focus tiêu đề.
- [ ] **Step 4: Chạy** `pnpm test && pnpm typecheck && pnpm lint && pnpm arch && pnpm check:tokens`. Kỳ vọng: pass.
- [ ] **Step 5: Commit** `Web: trang đặt lại mật khẩu`.

### Task 8: Tài liệu và kiểm tra cuối

**Files:**
- Modify: `docs/tasks/auth.md`, `docs/architecture/auth.md`, `docs/superpowers/specs/2026-12-01-quen-mat-khau-design.md` (chỉ nếu lệch)

- [ ] **Step 1: `docs/tasks/auth.md`:** AUTH-17 `[x]` với dòng "Xong (nhánh feat/auth-forgot-password)" + tóm tắt lệch (link `#token` từ `CORS_ORIGIN`, bỏ `redirectTo`, giới hạn theo email trả 200, chưa làm đều thời gian); thêm dòng lịch sử `01/12/2026`.
- [ ] **Step 2: `docs/architecture/auth.md`:** mục 7 thêm bảng "Lệch so với đề xuất ban đầu (đã triển khai)" theo spec 4.9 và đoạn ghi Drizzle ghi thẳng (`markVerifiedAfterReset`) bỏ qua `databaseHooks`; mục 3.3 dòng `/request-password-reset` ghi "đã triển khai: 10/IP/giờ, 3/email/giờ (vượt vẫn trả 200)", thêm dòng `/reset-password` 10/IP/15 phút.
- [ ] **Step 3: Kiểm tra cuối:** `cd backend && pnpm test && pnpm check`; `cd web && pnpm test && pnpm typecheck && pnpm lint && pnpm arch && pnpm check:tokens`. Thử tay với Mailpit: xin link, mở link, đặt lại, đăng nhập.
- [ ] **Step 4: Commit** `Docs: AUTH-17 xong`.
