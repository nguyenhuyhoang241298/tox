# Đăng ký tài khoản (đợt 1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng đăng ký bằng email + mật khẩu, xác minh email bằng link + nhập lại mật khẩu, rồi được đăng nhập vào trang chủ học viên.

**Architecture:** Backend gắn Better Auth 1.7.29 vào Express 5 ở `/api/v1/auth/*`, dữ liệu qua Drizzle/PostgreSQL. Một hook `before` áp chính sách mật khẩu và chống chiếm trước tài khoản; một plugin thay endpoint `GET /verify-email` bằng `POST /verify-email-with-password`. Web dùng `better-auth/react` client, form react-hook-form + zod, chia theo FSD (`shared` → `entities/session` → `features/sign-up`, `features/verify-email` → `pages`).

**Tech Stack:** Express 5, better-auth 1.7.29, drizzle-orm 0.45 + pg, @node-rs/argon2, PGlite (test), Vitest + Supertest; React 19, react-router 8, TanStack Query 5, react-hook-form, @hookform/resolvers, zod 4, @zxcvbn-ts.

**Spec:** `docs/superpowers/specs/2026-11-30-dang-ky-tai-khoan-design.md` (đọc kèm `docs/architecture/auth.md`, `docs/design/DESIGN.md`).

## Global Constraints

- `better-auth` pin đúng `1.7.29` ở cả backend và web (không `^`). CLI sinh schema: `pnpm dlx auth@1.7.29 generate`.
- Mật khẩu 12–128 ký tự (`.length`), chấp nhận Unicode và khoảng trắng, không cắt bớt, không bắt hoa/số/ký tự đặc biệt.
- Argon2id: `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`.
- Không log mật khẩu, token, cookie, link xác minh ở production. ConsoleMailer chỉ dùng khi `NODE_ENV` là `development` hoặc `test`.
- Link xác minh: `${CORS_ORIGIN}/verify-email#token=<jwt>`; token hết hạn 24 giờ.
- Rate limit Better Auth (memory): `/sign-up/email` 20/3600s, `/send-verification-email` 3/3600s, `/verify-email-with-password` 10/900s; IP chỉ đọc từ header `x-tox-client-ip` do server đặt.
- Backend: code style Biome (tab), comment tiếng Việt như code hiện có; `pnpm check`, `pnpm test`, `pnpm build` phải pass.
- Web: chỉ semantic token, tái dùng `shared/ui`, cỡ chữ theo thang `text-h1/h2/body/label/caption`; `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm arch`, `pnpm check:tokens` phải pass. Microcopy tiếng Việt có dấu đầy đủ.
- Không chạy `pnpm db:migrate` vào DB trên VPS khi chưa hỏi chủ dự án.

## Review Focus

1. Email khác hoa thường (`A@Gmail.com` sau `a@gmail.com`) khi đăng ký lại → vẫn được coi là cùng tài khoản: hook thay mật khẩu đúng user (test ở Task 4).
2. Bấm link xác minh hai lần / mở link ở tab thứ hai sau khi đã kích hoạt → thông báo "đã xác minh", không báo lỗi (test ở Task 5 và Task 9).
3. Mật khẩu tiếng Việt có dấu và khoảng trắng (`"mật khẩu của tôi dài"`), đúng 128 ký tự → được chấp nhận ở cả web và server; 129 ký tự → bị từ chối ở cả hai (test ở Task 2 và Task 8).
4. Mất mạng hoặc server 500 khi submit → form giữ nguyên dữ liệu, có thông báo lỗi chung, nút gửi bật lại (test ở Task 8).
5. Mở `/verify-email` không có `#token` hoặc reload sau khi token đã bị xóa khỏi URL → hiện form gửi lại link, không treo (test ở Task 9).

---

### Task 1: Biến môi trường + Mailer

**Files:**
- Modify: `backend/src/common/utils/envConfig.ts`, `backend/.env.template`, `backend/vite.config.mts`
- Create: `backend/src/common/mailer/mailer.ts`, `consoleMailer.ts`, `index.ts`
- Test: `backend/src/common/mailer/__tests__/mailer.test.ts`

**Interfaces:**
- Produces:
  - `env.BETTER_AUTH_SECRET: string` (min 32), `env.BETTER_AUTH_URL: string` (url), `env.HIBP_ENABLED: boolean` (mặc định `true`, đọc `"false"` là false).
  - `interface MailMessage { to: string; subject: string; text: string }`
  - `interface Mailer { send(message: MailMessage): Promise<void> }`
  - `createMailer(nodeEnv: "development" | "production" | "test"): Mailer` — production ném `Error("Chưa cấu hình Mailer cho production (AUTH-08)")`.
  - `export const mailer: Mailer` (singleton theo `env.NODE_ENV`)
  - `sendInBackground(message: MailMessage): void` — gọi `mailer.send`, bắt lỗi và `logger.error` chỉ với `to` và `subject`.

- [ ] **Step 1:** Thêm vào `test.env` của `vite.config.mts`: `BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123"`, `BETTER_AUTH_URL: "http://localhost:8080"`, `TRUST_PROXY: "1"`, `HIBP_ENABLED: "false"`.
- [ ] **Step 2: Viết test fail:** `createMailer("production")` ném lỗi; `createMailer("development").send(msg)` gọi logger info có chứa `msg.text`; `sendInBackground` khi `send` reject thì không ném và log không chứa `msg.text`.
- [ ] **Step 3:** Chạy `pnpm test src/common/mailer` → FAIL (module chưa có).
- [ ] **Step 4:** Implement envConfig (3 biến), `.env.template` (kèm hướng dẫn `openssl rand -base64 32`), mailer.
- [ ] **Step 5:** `pnpm test` → PASS toàn bộ (test cũ vẫn xanh).
- [ ] **Step 6:** Commit `"Thêm biến môi trường Better Auth và Mailer (console)"`.

### Task 2: Mật khẩu — Argon2id, chính sách, HIBP

**Files:**
- Create: `backend/src/api/auth/password.ts`, `backend/src/api/auth/data/common-passwords.txt` (hoặc nguồn tương đương, người làm chọn; ghi nguồn + giấy phép ở đầu file/README)
- Test: `backend/src/api/auth/__tests__/password.test.ts`

**Interfaces:**
- Produces:
  - `hashPassword(password: string): Promise<string>`, `verifyPassword(args: { hash: string; password: string }): Promise<boolean>` (đúng chữ ký `emailAndPassword.password` của Better Auth).
  - `type PasswordPolicyCode = "PASSWORD_TOO_COMMON" | "PASSWORD_CONTAINS_BLOCKED_WORD" | "PASSWORD_MATCHES_EMAIL"`
  - `checkPasswordPolicy(password: string, email: string): PasswordPolicyCode | null` (độ dài do Better Auth kiểm tra).
  - `isPwnedPassword(password: string, opts?: { fetchFn?: typeof fetch; timeoutMs?: number }): Promise<boolean>` — mặc định timeout 2000; lỗi/timeout → `false` + `logger.warn` (không log mật khẩu).

- [ ] **Step 1: Viết test fail:**
  - `verifyPassword({ hash: await hashPassword("một cụm từ dài"), password: "một cụm từ dài" })` → `true`; sai → `false`; hash bắt đầu `$argon2id$v=19$m=19456,t=2,p=1$`.
  - `checkPasswordPolicy("password1234", "a@x.com")` → `"PASSWORD_TOO_COMMON"`; `("hocTOEICmoingay", ...)` → `"PASSWORD_CONTAINS_BLOCKED_WORD"`; `("xyzTox2026abcd", ...)` → `"PASSWORD_CONTAINS_BLOCKED_WORD"`; `("nguyenvana2026!", "nguyenvana@gmail.com")` → `"PASSWORD_MATCHES_EMAIL"`; `("ab@x.com", "ab@x.com")` → `"PASSWORD_MATCHES_EMAIL"`; local part `"ab"` (< 4 ký tự) không bị chặn khi chỉ chứa `"ab"`; `("mật khẩu của tôi dài", "a@x.com")` → `null`.
  - `isPwnedPassword`: `fetchFn` trả body chứa hậu tố SHA-1 của `"password"` (`1E4C9B93F3F0682250B6CF8331B7EE68FD8`) → `true` và URL gọi là `https://api.pwnedpasswords.com/range/5BAA6`, header `Add-Padding: true`; body không chứa → `false`; `fetchFn` không bao giờ resolve với `timeoutMs: 50` → `false`; `fetchFn` reject → `false`.
- [ ] **Step 2:** `pnpm test src/api/auth/__tests__/password.test.ts` → FAIL.
- [ ] **Step 3:** `pnpm add @node-rs/argon2` (pin), implement. Danh sách phổ biến nạp một lần vào `Set` lowercase.
- [ ] **Step 4:** Test → PASS. Đo thời gian `hashPassword` trên máy dev (trung bình 10 lần), ghi số liệu để Task 10 đưa vào tài liệu.
- [ ] **Step 5:** Commit `"Băm mật khẩu Argon2id, chính sách mật khẩu, kiểm tra HIBP"`.

### Task 3: Nền Better Auth — schema, mount vào Express, IP, harness test

**Files:**
- Modify: `backend/package.json`, `backend/tsconfig.json` (`"moduleResolution": "Bundler"` để resolve subpath exports của better-auth), `backend/src/server.ts`, `backend/src/db/schema/index.ts`
- Create: `backend/src/api/auth/auth.ts`, `backend/src/api/auth/clientIp.ts`, `backend/src/db/schema/auth.ts` (sinh bằng CLI), `backend/drizzle/*` (migration sinh bằng `pnpm db:generate`), `backend/src/test/testDb.ts`
- Test: `backend/src/api/auth/__tests__/authMount.test.ts`

**Interfaces:**
- Produces:
  - `export const auth` (`betterAuth({...})`) — Task 3 chỉ có: `baseURL`, `basePath: "/api/v1/auth"`, `secret`, `trustedOrigins: [env.CORS_ORIGIN]`, `database: drizzleAdapter(db, { provider: "pg", schema })`, `advanced: { database: { generateId: "uuid" }, ipAddress: { ipAddressHeaders: ["x-tox-client-ip"] } }`, `emailAndPassword: { enabled: true }`.
  - `export const CLIENT_IP_HEADER = "x-tox-client-ip"`; `clientIp: RequestHandler` — xóa header client gửi, đặt lại `= req.ip`.
  - `backend/src/test/testDb.ts`: `createTestDbModule(): Promise<{ db; pool: null; checkDatabaseConnection(): Promise<void>; closeDatabase(): Promise<void> }>` — PGlite + `drizzle-orm/pglite` cùng `schema` và `casing: "snake_case"`, chạy migration từ thư mục `drizzle/` bằng `drizzle-orm/pglite/migrator`. Test tích hợp dùng: `vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()))`.
  - Thứ tự `server.ts`: `trust proxy` → `cors` → `helmet` → `clientIp` → `app.all("/api/v1/auth/*splat", toNodeHandler(auth))` → `express.json()` → `urlencoded` → `rateLimiter` → `requestLogger` → routes.

- [ ] **Step 1:** `pnpm add better-auth@1.7.29`, `pnpm add -D @electric-sql/pglite` (pin). Sửa `tsconfig.json`; `pnpm build` vẫn pass.
- [ ] **Step 2:** Tạo `auth.ts` tối thiểu, sinh schema `pnpm dlx auth@1.7.29 generate --config src/api/auth/auth.ts --output src/db/schema/auth.ts` (kiểm tra id là `uuid`), export trong `schema/index.ts`, `pnpm db:generate` (không chạy `db:migrate`).
- [ ] **Step 3: Viết test fail** (`authMount.test.ts`, dùng `vi.mock("@/db", ...)`):
  - `GET /api/v1/auth/ok` → 200, body `{ ok: true }`.
  - `clientIp` (test middleware riêng với app Express nhỏ, `trust proxy` 1): request có `X-Forwarded-For: 203.0.113.7` và `x-tox-client-ip: 1.1.1.1` → handler phía sau thấy `req.headers["x-tox-client-ip"] === "203.0.113.7"`.
  - `GET /api/v1/health-check` vẫn 200.
- [ ] **Step 4:** Chạy → FAIL. Implement `clientIp`, mount trong `server.ts`.
- [ ] **Step 5:** `pnpm test` → PASS toàn bộ; `pnpm check`; `pnpm build`.
- [ ] **Step 6:** Commit `"Cài Better Auth, sinh schema, mount ở /api/v1/auth"`.

### Task 4: Đăng ký — cấu hình, hook, email, rate limit

**Files:**
- Modify: `backend/src/api/auth/auth.ts`
- Create: `backend/src/api/auth/hooks.ts`, `backend/src/api/auth/emails.ts`
- Test: `backend/src/api/auth/__tests__/signUp.test.ts`

**Interfaces:**
- Consumes: Task 1 `sendInBackground`, `mailer`; Task 2 `hashPassword`, `verifyPassword`, `checkPasswordPolicy`, `isPwnedPassword`; Task 3 harness.
- Produces:
  - `emails.ts`: `verifyEmailMessage(user: { email: string; name: string }, url: string): MailMessage` (tiêu đề `"Kích hoạt tài khoản TOX"`), `signupAttemptMessage(user): MailMessage` (tiêu đề `"Có người vừa thử đăng ký TOX bằng email của bạn"`, nội dung: nếu là bạn thì tài khoản đã có sẵn, chức năng đăng nhập sẽ sớm có; nếu không phải bạn thì bỏ qua email này).
  - `buildVerifyUrl(token: string): string` → `${env.CORS_ORIGIN}/verify-email#token=${token}`.
  - `hooks.ts`: `signUpHook = createAuthMiddleware(...)`; chỉ chạy khi `ctx.path === "/sign-up/email"`. Thứ tự: nếu `password.length` ngoài 12–128 thì `return` ngay (để Better Auth trả `PASSWORD_TOO_SHORT`/`PASSWORD_TOO_LONG`) → `checkPasswordPolicy` → nếu `env.HIBP_ENABLED` thì `isPwnedPassword` → **luôn** `hashPassword` một lần → nếu user theo `email.toLowerCase()` tồn tại và `emailVerified === false` thì `internalAdapter.updatePassword(user.id, hash)`. Lỗi: `throw new APIError("BAD_REQUEST", { code, message })` với `code` là `PasswordPolicyCode` hoặc `"PASSWORD_COMPROMISED"`.
  - Cấu hình `auth.ts` thêm: `emailAndPassword: { enabled, requireEmailVerification: true, minPasswordLength: 12, maxPasswordLength: 128, password: { hash: hashPassword, verify: verifyPassword }, onExistingUserSignUp }`, `emailVerification: { sendOnSignUp: true, expiresIn: 86400, sendVerificationEmail: ({ user, token }) => sendInBackground(verifyEmailMessage(user, buildVerifyUrl(token))) }`, `rateLimit` (Global Constraints), `hooks: { before: signUpHook }`. `onExistingUserSignUp`: đã xác minh → `signupAttemptMessage`; chưa xác minh → gửi link mới bằng `sendVerificationEmailFn` (export từ `better-auth/api`) hoặc tự tạo token bằng `createEmailVerificationToken(secret, email, undefined, 86400, { userId })` — chọn cách chạy được với context của callback.

- [ ] **Step 1: Viết test fail** (`signUp.test.ts`, mọi request có header `Origin: http://localhost:5173` và `X-Forwarded-For` riêng mỗi test; `const send = vi.spyOn(mailer, "send")`; email bất đồng bộ nên dùng `await vi.waitFor(...)`):
  - `sign up new email sends verification link to web`: POST `/api/v1/auth/sign-up/email` `{ name: "An", email: "an@example.com", password: "mot cum tu rat dai" }` → 200, `body.token === null`; email gửi tới `an@example.com`, `text` khớp `/http:\/\/localhost:5173\/verify-email#token=[\w.-]+/`.
  - `duplicate verified email gives same response`: tạo user đã xác minh (đăng ký rồi `UPDATE user SET email_verified = true`), đăng ký lại → status bằng nhau và `Object.keys(body)` + `Object.keys(body.user)` bằng nhau so với đăng ký email mới; email cảnh báo có tiêu đề `"Có người vừa thử đăng ký TOX bằng email của bạn"`; mật khẩu cũ vẫn verify được (đọc hash từ bảng `account`).
  - `re-sign-up unverified email replaces password and sends new link`: đăng ký `x@example.com` với P1, rồi `X@Example.com` với P2 → hash trong `account` verify được P2, không verify được P1; có email xác minh thứ hai.
  - `policy errors are identical for existing and new emails`: `"password1234"` với email đã có và email mới → cùng 400, cùng `code: "PASSWORD_TOO_COMMON"`.
  - `length limits`: 11 ký tự → 400 `PASSWORD_TOO_SHORT`; 129 ký tự → 400 `PASSWORD_TOO_LONG`; đúng 128 ký tự `"á".repeat(128)` → 200.
  - `rate limit by trusted IP`: 20 lần từ `X-Forwarded-For: 198.51.100.9` (đổi `x-tox-client-ip` mỗi lần) → lần 21 trả 429; cùng lúc IP `198.51.100.10` vẫn 200.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Implement theo Interfaces.
- [ ] **Step 4:** `pnpm test` → PASS; `pnpm check`.
- [ ] **Step 5:** Commit `"Đăng ký bằng email: chính sách mật khẩu, chống chiếm trước, email xác minh"`.

### Task 5: Xác minh email có nhập lại mật khẩu

**Files:**
- Create: `backend/src/api/auth/verifyEmailPlugin.ts`
- Modify: `backend/src/api/auth/auth.ts` (`disabledPaths: ["/verify-email"]`, `plugins: [verifyEmailWithPassword()]`)
- Test: `backend/src/api/auth/__tests__/verifyEmail.test.ts`

**Interfaces:**
- Produces:
  - `verifyEmailWithPassword(): BetterAuthPlugin` (id `"verify-email-with-password"`), endpoint `POST /verify-email-with-password`, body zod `{ token: string, password: string }`.
  - Thành công: 200 `{ status: true, alreadyVerified: false }` + `Set-Cookie` session (dùng `internalAdapter.createSession` + `setSessionCookie` từ `better-auth/cookies`). Đã xác minh: 200 `{ status: true, alreadyVerified: true }`, không tạo session.
  - Lỗi: 400 `code` ∈ `"TOKEN_EXPIRED" | "INVALID_TOKEN" | "INVALID_PASSWORD"` (user không có, `userId` không khớp, không có account `credential` → `INVALID_TOKEN`). Verify JWT bằng `jose.jwtVerify(token, secret, { algorithms: ["HS256"] })`, payload cần `email` và `userId`.

- [ ] **Step 1: Viết test fail** (lấy token từ email của Task 4, regex `#token=([\w.-]+)`):
  - đúng mật khẩu → 200, có cookie; `GET /api/v1/auth/get-session` với cookie đó trả `user.email` và `user.emailVerified === true`.
  - gọi lại lần hai cùng token → 200 `alreadyVerified: true`.
  - sai mật khẩu → 400 `INVALID_PASSWORD`, user vẫn `email_verified = false`.
  - token bị sửa 1 ký tự → 400 `INVALID_TOKEN`; token hết hạn (`vi.useFakeTimers` + tiến 24h+1s, hoặc ký JWT `exp` quá khứ bằng cùng secret) → 400 `TOKEN_EXPIRED`.
  - `GET /api/v1/auth/verify-email?token=...` → 404.
  - **chiếm trước:** đăng ký X với P1, đăng ký lại X với P2, dùng token **mới nhất**: verify với P1 → 400; với P2 → 200; sau đó `POST /sign-in/email` với P1 → không thành công, với P2 → 200.
  - `POST /sign-in/email` khi chưa xác minh → bị từ chối (status ≠ 200).
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Implement. **Step 4:** `pnpm test`, `pnpm check`, `pnpm build` → PASS.
- [ ] **Step 5:** Commit `"Xác minh email bằng POST kèm mật khẩu, tắt GET /verify-email"`.

### Task 6: Web — auth client và session thật

**Files:**
- Modify: `web/package.json`, `web/src/shared/api/index.ts`, `web/src/shared/config/routes.ts`, `web/src/entities/session/*`, `web/src/app/root-page.tsx`, `web/src/pages/home/ui/home-page.tsx` (+ test), `web/src/pages/coming-soon/ui/coming-soon-page.tsx`, `web/src/app/router.tsx`
- Create: `web/src/shared/api/auth-client.ts`
- Test: `web/src/app/root-page.test.tsx`

**Interfaces:**
- Produces:
  - `authClient = createAuthClient({ baseURL: env.VITE_API_URL, basePath: "/api/v1/auth", fetchOptions: { credentials: "include" } })` export từ `@/shared/api`.
  - `ROUTES.verifyEmail = "/verify-email"`.
  - `entities/session`: `type SessionUser = { id: string; name: string; email: string }`; `useSession(): { user: SessionUser | null; isPending: boolean; refetch(): Promise<void> }`; `useSignOut(): () => Promise<void>`. Xóa Zustand store và `useSignIn` (gỡ `zustand` nếu không còn dùng).
  - `RootPage`: `isPending` → render `null`; có user → `HomePage`, không → `LandingPage`.
  - `HomePage`: chào `user.name`; nút đăng xuất ẩn đi (xóa khỏi JSX, để comment `// TODO(AUTH-15): hiện lại nút đăng xuất khi có /login`).
  - `ComingSoonPage`: bỏ prop `demoSignIn` và nút demo; bỏ `demoSignIn` khỏi `COMING_SOON` trong router.

- [ ] **Step 1:** `pnpm add better-auth@1.7.29`.
- [ ] **Step 2: Viết test fail** (`vi.mock("@/entities/session")`): pending → không có heading landing lẫn home; có user `{ name: "Lan" }` → thấy `"Xin chào, Lan!"` và không có nút tên `/Đăng xuất/`; không user → landing.
- [ ] **Step 3:** Chạy `pnpm test` → FAIL. **Step 4:** Implement. Sửa test home hiện có cho hợp `useSession`.
- [ ] **Step 5:** `pnpm typecheck && pnpm lint && pnpm test && pnpm arch && pnpm check:tokens` → PASS.
- [ ] **Step 6:** Commit `"Web: auth client Better Auth, session thật, ẩn đăng xuất"`.

### Task 7: shared/ui — Label, FormField, PasswordInput

**Files:**
- Create: `web/src/shared/ui/label.tsx`, `form-field.tsx`, `password-input.tsx`; Modify: `web/src/shared/ui/index.ts`, `web/src/pages/dev-ui/ui/dev-ui-page.tsx`
- Test: `web/src/shared/ui/form-field.test.tsx`, `password-input.test.tsx`

**Interfaces:**
- Produces:
  - `Label(props: ComponentProps<'label'>)` — `text-label`, `text-foreground`.
  - `FormField({ id, label, description?, error?, children }: { id: string; label: string; description?: string; error?: string; children: ReactElement })` — clone child với `id`, `aria-invalid={!!error}`, `aria-describedby` trỏ tới id mô tả/lỗi; lỗi hiển thị `text-label text-danger` kèm icon `CircleAlert` (không chỉ màu), `role="alert"`.
  - `PasswordInput(props: Omit<ComponentProps<'input'>, 'type'>)` — `Input` + nút icon 44×44 bên phải (`Eye`/`EyeOff`, stroke 1.75), `aria-label` "Hiện mật khẩu"/"Ẩn mật khẩu", `aria-pressed`; forward `ref` (React 19 prop) để dùng với `register`.

- [ ] **Step 1: Viết test fail:** FormField có error → input `aria-invalid="true"`, `aria-describedby` chứa id của phần tử chứa text lỗi; PasswordInput mặc định `type="password"`, bấm nút "Hiện mật khẩu" → `type="text"` và nhãn đổi thành "Ẩn mật khẩu".
- [ ] **Step 2:** FAIL. **Step 3:** Implement + thêm mục vào `/dev/ui`. **Step 4:** bộ lệnh kiểm tra web → PASS.
- [ ] **Step 5:** Commit `"shared/ui: Label, FormField, PasswordInput"`.

### Task 8: features/sign-up + trang /register

**Files:**
- Create: `web/src/features/sign-up/{index.ts, model/schema.ts, model/use-sign-up.ts, model/errors.ts, lib/password-strength.ts, ui/sign-up-form.tsx, ui/password-strength-meter.tsx, ui/sign-up-success.tsx}`, `web/src/pages/register/{index.ts, ui/register-page.tsx}`, `web/src/app/guest-only.tsx`
- Modify: `web/package.json`, `web/src/app/router.tsx`
- Test: `web/src/features/sign-up/ui/sign-up-form.test.tsx`

**Interfaces:**
- Consumes: Task 6 `authClient`, `useSession`; Task 7 `FormField`, `PasswordInput`.
- Produces:
  - `signUpSchema` (zod): `name` trim 1–100 ("Vui lòng nhập họ và tên"), `email` (`z.email`, "Email không hợp lệ"), `password` 12–128 ("Mật khẩu cần ít nhất 12 ký tự" / "Mật khẩu tối đa 128 ký tự"), refine password ≠ email ("Mật khẩu không được trùng email"). `type SignUpValues`.
  - `useSignUp()` → `useMutation<void, SignUpError, SignUpValues>` gọi `authClient.signUp.email({ ...values, callbackURL: "/" })`; `{ error }` khác null thì ném `SignUpError { code?: string; status: number }`.
  - `toSignUpErrorMessage(err): { field: 'password' | 'email' | null; message: string }` với bảng:
    | code/status | field | message |
    | --- | --- | --- |
    | `PASSWORD_TOO_SHORT` | password | Mật khẩu cần ít nhất 12 ký tự. |
    | `PASSWORD_TOO_LONG` | password | Mật khẩu tối đa 128 ký tự. |
    | `PASSWORD_TOO_COMMON` | password | Mật khẩu này quá phổ biến. Hãy thử một cụm từ chỉ bạn biết. |
    | `PASSWORD_CONTAINS_BLOCKED_WORD` | password | Mật khẩu không nên chứa "TOX" hoặc "TOEIC". |
    | `PASSWORD_MATCHES_EMAIL` | password | Mật khẩu không được giống email. |
    | `PASSWORD_COMPROMISED` | password | Mật khẩu này đã bị lộ trong một vụ rò rỉ dữ liệu. Hãy chọn mật khẩu khác. |
    | `INVALID_EMAIL` | email | Email không hợp lệ. |
    | status 429 | null | Bạn thử quá nhiều lần, vui lòng đợi rồi thử lại. |
    | còn lại / lỗi mạng | null | Không tạo được tài khoản. Vui lòng thử lại. |
  - `estimatePasswordStrength(password: string): Promise<{ score: 0 | 1 | 2 | 3 | 4; label: string }>` — import động `@zxcvbn-ts/core` + `@zxcvbn-ts/language-common`; nhãn: 0–1 "Yếu", 2 "Trung bình", 3 "Khá mạnh", 4 "Mạnh".
  - `SignUpForm()`: theo sketch ở spec 5.3, `mode: "onTouched"`, `shouldFocusError: true`; `autocomplete` `name` / `email` / `new-password`; thành công → `SignUpSuccess({ email, onResend, onChangeEmail })` với nút "Gửi lại email" (`authClient.sendVerificationEmail({ email, callbackURL: "/" })`, sau khi gửi hiện "Đã gửi lại." và khóa nút 60 giây) và "Đổi email khác".
  - `GuestOnly({ children })`: `isPending` → `null`; có user → `<Navigate to="/" replace />`.
  - Router: `/register` → `<GuestOnly><RegisterPage /></GuestOnly>`; xóa mục register khỏi `COMING_SOON`.

- [ ] **Step 1:** `pnpm add react-hook-form @hookform/resolvers @zxcvbn-ts/core @zxcvbn-ts/language-common` (pin).
- [ ] **Step 2: Viết test fail** (mock `@/shared/api` authClient; mock `../lib/password-strength`):
  - submit rỗng → 3 lỗi đúng chữ, focus vào ô "Họ và tên".
  - mật khẩu `"mật khẩu của tôi dài"` hợp lệ; `"á".repeat(129)` → "Mật khẩu tối đa 128 ký tự".
  - submit hợp lệ → `authClient.signUp.email` được gọi với `{ name, email, password, callbackURL: "/" }`; thấy "Đã gửi link kích hoạt tới" và email.
  - server trả `{ error: { code: "PASSWORD_TOO_COMMON", status: 400 } }` → lỗi dưới ô mật khẩu, ô vẫn giữ giá trị.
  - `signUp.email` reject (lỗi mạng) → thông báo "Không tạo được tài khoản. Vui lòng thử lại.", các ô giữ giá trị, nút "Tạo tài khoản" bật lại.
  - status 429 → thông báo rate limit.
- [ ] **Step 3:** FAIL. **Step 4:** Implement. **Step 5:** bộ lệnh kiểm tra web → PASS; kiểm tra bundle: `pnpm build` và xác nhận zxcvbn nằm ở chunk riêng.
- [ ] **Step 6:** Commit `"Trang đăng ký: form react-hook-form, đo độ mạnh mật khẩu"`.

### Task 9: features/verify-email + trang /verify-email

**Files:**
- Create: `web/src/features/verify-email/{index.ts, model/use-verify-email.ts, model/use-resend-verification.ts, ui/verify-email-panel.tsx, ui/resend-verification-form.tsx}`, `web/src/pages/verify-email/{index.ts, ui/verify-email-page.tsx}`
- Modify: `web/src/app/router.tsx`
- Test: `web/src/features/verify-email/ui/verify-email-panel.test.tsx`, `web/src/pages/verify-email/ui/verify-email-page.test.tsx`

**Interfaces:**
- Consumes: Task 6 `authClient`, `useSession().refetch`; Task 7 `FormField`, `PasswordInput`.
- Produces:
  - `useVerifyEmail()` → mutation `{ token, password }` gọi `authClient.$fetch("/verify-email-with-password", { method: "POST", body })`, trả `{ alreadyVerified: boolean }`, ném `{ code?: string; status: number }`.
  - `useResendVerification()` → mutation `email` gọi `authClient.sendVerificationEmail({ email, callbackURL: "/" })`.
  - `VerifyEmailPanel({ token }: { token: string })`: ô "Mật khẩu bạn vừa đặt" (`autocomplete="current-password"`) + nút "Kích hoạt tài khoản". Thành công → `refetch()` rồi `navigate("/", { replace: true })`. `alreadyVerified` → "Email của bạn đã được xác minh." + nút về trang chủ. `INVALID_PASSWORD` → lỗi ở ô: "Mật khẩu không đúng. Nếu bạn đã đăng ký lại, hãy dùng link trong email mới nhất." `TOKEN_EXPIRED`/`INVALID_TOKEN` → "Link đã hết hạn hoặc không hợp lệ." + `ResendVerificationForm`. 429 → thông báo rate limit như Task 8.
  - `ResendVerificationForm()`: ô email + nút "Gửi lại link"; sau khi gửi luôn hiện "Nếu email này có tài khoản chưa xác minh, chúng tôi đã gửi link mới."
  - `VerifyEmailPage`: đọc `token` từ `location.hash` (`URLSearchParams(hash.slice(1)).get("token")`) **một lần** vào state, rồi `history.replaceState(null, "", location.pathname)`; không có token → tiêu đề "Xác minh email" + `ResendVerificationForm`.
  - Router: `ROUTES.verifyEmail` → `VerifyEmailPage` (không bọc `GuestOnly`).

- [ ] **Step 1: Viết test fail:** đúng mật khẩu → `$fetch` gọi với `{ token: "t", password }`, `refetch` được gọi, điều hướng tới `/`; `alreadyVerified` → thấy "Email của bạn đã được xác minh."; `INVALID_PASSWORD` → lỗi ở ô; `TOKEN_EXPIRED` → thấy form gửi lại; page với hash `#token=abc` → panel nhận `"abc"` và `window.location.hash === ""` sau render; page không hash → form gửi lại; gửi lại → thông điệp chung.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** bộ lệnh kiểm tra web → PASS.
- [ ] **Step 5:** Commit `"Trang xác minh email: nhập lại mật khẩu, gửi lại link"`.

### Task 10: Tài liệu + chạy thử đầu-cuối

**Files:**
- Modify: `docs/tasks/auth.md`, `docs/architecture/auth.md`, `backend/README.md`, `docs/architecture/overview.md` (nếu cây thư mục đổi)

- [ ] **Step 1:** `docs/tasks/auth.md`: đánh dấu `[x]` AUTH-04, 05, 10, 11, 13, 14; AUTH-07 và AUTH-08 ghi "một phần" + phần còn lại (RequireAuth; Resend/Mailpit/React Email). Thêm dòng lịch sử 30/11/2026. Ghi chú AUTH-13 rate limit 20/giờ, AUTH-15 cần hiện lại nút đăng xuất.
- [ ] **Step 2:** `docs/architecture/auth.md`: mục 12 đánh dấu tạm chốt 12 ký tự + Argon2id (kèm số đo ở Task 2); mục 6.4 ghi lệch (JWT, POST có mật khẩu, link dùng `#`); mục 6.3 HIBP tự viết fail-open; mục 3.3 sign-up 20/giờ/IP; mục 2.2 thêm `clientIp`; lịch sử thay đổi. Pin version `1.7.29` ở mục 1.1.
- [ ] **Step 3:** `backend/README.md`: tạo `BETTER_AUTH_SECRET`, migration auth, cách lấy link xác minh từ log khi dev.
- [ ] **Step 4:** Hỏi chủ dự án trước khi chạy `pnpm db:migrate` lên DB VPS. Sau khi được đồng ý: chạy migrate, `pnpm dev` ở backend và web, đăng ký trên trình duyệt → copy link từ log → nhập mật khẩu → vào trang chủ thấy tên mình. Ghi kết quả vào mô tả PR.
- [ ] **Step 5:** Toàn bộ kiểm tra backend (`pnpm check && pnpm test && pnpm build`) và web (`pnpm typecheck && pnpm lint && pnpm test && pnpm arch && pnpm check:tokens && pnpm build`) → PASS.
- [ ] **Step 6:** Commit `"Cập nhật tài liệu xác thực sau đợt đăng ký"`.
