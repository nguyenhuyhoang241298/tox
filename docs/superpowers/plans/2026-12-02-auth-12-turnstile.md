# AUTH-12 Turnstile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bắt buộc token Cloudflare Turnstile hợp lệ cho `/sign-up/email`, `/sign-in/email`, `/request-password-reset`; web lấy token bằng widget ẩn và gửi qua header `x-captcha-response`.

**Architecture:** Backend bật plugin `captcha` của Better Auth (chạy ở `onRequest`, **sau** rate limit theo IP, **trước** before hook nên không đụng bộ đếm đăng nhập sai). Web có hook `useCaptcha` + component `CaptchaField` dùng chung; ba form khóa nút tới khi có token và reset widget sau mỗi lần gửi.

**Tech Stack:** Better Auth 1.7.29 (`better-auth/plugins` → `captcha`), Express, Vitest + Supertest + PGlite; React 19, TanStack Query, react-hook-form, `@marsidev/react-turnstile`.

**Spec:** `docs/superpowers/specs/2026-12-02-auth-12-turnstile-design.md`

## Global Constraints

- Mã lỗi thật của plugin (spec ghi sai tên, sửa theo đây): 400 `MISSING_RESPONSE`, 403 `VERIFICATION_FAILED`, 500 `UNKNOWN_ERROR`. Body `{ message, code }`.
- Secret test luôn pass `1x0000000000000000000000000000000AA`, luôn fail `2x0000000000000000000000000000000AA`; site key test luôn pass `1x00000000000000000000AA`.
- Header: `x-captcha-response`.
- Copy cố định:
  - `CAPTCHA_FAILED_MESSAGE` = `Không xác minh được bạn không phải robot. Vui lòng thử lại.`
  - `CAPTCHA_UNAVAILABLE_MESSAGE` = `Không kiểm tra bảo mật được lúc này. Vui lòng thử lại sau.`
  - `CAPTCHA_LOAD_FAILED_MESSAGE` = `Không tải được bước kiểm tra bảo mật. Kiểm tra kết nối rồi tải lại trang.`
  - Nhãn nút khi chưa có token: `Đang kiểm tra bảo mật…`
- Web: theo `docs/design/DESIGN.md`, chỉ token ngữ nghĩa, `pnpm check:tokens` pass; không copy-paste (CLAUDE.md).
- Test không gọi mạng thật, trừ test có cờ `TURNSTILE_LIVE=1`.
- Không đổi ngưỡng rate limit.

## Review Focus

1. **Token đã dùng bị gửi lại** sau một lần lỗi (sai mật khẩu, 429): phải reset widget và khóa nút tới khi có token mới. → test "resets the widget after a failed submit" ở Task 3.
2. **Token hết hạn khi người dùng điền form lâu** (>5 phút): `onExpire` phải đưa `token` về `null` (nút khóa lại) cho tới khi widget tự lấy token mới. → test `useCaptcha` ở Task 2.
3. **Cloudflare bị chặn/không tải được** (mạng trường học): người dùng phải thấy `CAPTCHA_LOAD_FAILED_MESSAGE`, không phải nút quay mãi. → test `CaptchaField` ở Task 2.
4. **CAPTCHA sai không được tính là lần đăng nhập sai** (bộ đếm AUTH-16). → test backend ở Task 1.
5. **Lỗi 500 của các endpoint khác không bị báo là lỗi CAPTCHA:** chỉ `code === 'UNKNOWN_ERROR'` mới dùng `CAPTCHA_UNAVAILABLE_MESSAGE`. → test `toCaptchaErrorMessage` ở Task 2.

---

### Task 1: Backend: plugin captcha, biến môi trường, stub siteverify

**Files:**
- Create: `backend/src/api/auth/captcha.ts`
- Create: `backend/src/test/setup.ts` (stub siteverify dùng chung)
- Create: `backend/src/api/auth/__tests__/captcha.test.ts`
- Create: `backend/src/api/auth/__tests__/captchaLive.test.ts`
- Modify: `backend/src/common/utils/envConfig.ts` (thêm `TURNSTILE_SECRET_KEY`)
- Modify: `backend/src/api/auth/auth.ts` (`plugins`)
- Modify: `backend/vite.config.mts` (`setupFiles: ["./src/test/setup.ts"]`)
- Modify: `backend/src/api/auth/__tests__/helpers.ts` (`signUp`, `signIn`, `requestReset` gắn header)
- Modify: các chỗ gọi `.post(SIGN_UP|SIGN_IN|REQUEST_RESET)` trực tiếp: `signUp.test.ts:185,208,253`, `signInLockout.test.ts:220`, `minResponseTimeAuth.test.ts` (gắn header)
- Modify: `backend/.env.template`, `deploy/backend.env.example`

**Interfaces:**
- Produces: `captchaOptions(e: { TURNSTILE_SECRET_KEY: string; CORS_ORIGIN: string; isProduction: boolean }): CloudflareTurnstileOptions` trong `captcha.ts`; `CAPTCHA_HEADER = "x-captcha-response"`.
- Produces (test): `captchaStub` trong `src/test/setup.ts`: `captchaStub.mode: "pass" | "fail" | "error"` (mặc định `"pass"`, đặt lại về `"pass"` trong `beforeEach`), `captchaStub.calls: { response: string; remoteip?: string }[]`; hằng `TEST_CAPTCHA_TOKEN = "test-captcha-token"` export từ `helpers.ts`.

- [ ] **Step 1: Thêm `TURNSTILE_SECRET_KEY` vào `envSchema`**: `z.string().min(1).optional()`; bắt buộc khi `NODE_ENV=production` (thêm vào vòng lặp kiểm tra cùng `RESEND_API_KEY`, `MAIL_FROM`); transform mặc định `1x0000000000000000000000000000000AA`. Thêm dòng (có chú thích tiếng Việt) vào `.env.template` (để trống, ghi "local dùng key test luôn pass") và `deploy/backend.env.example` (`TURNSTILE_SECRET_KEY=<secret-turnstile>`).

- [ ] **Step 2: Viết `src/test/setup.ts`**: trong `beforeEach`, `vi.spyOn(globalThis, "fetch")` (giữ bản gốc) — URL bắt đầu bằng `https://challenges.cloudflare.com/turnstile/v0/siteverify` thì ghi body vào `captchaStub.calls` và trả: `pass` → `{ success: true, hostname: "localhost" }`; `fail` → `{ success: false, "error-codes": ["invalid-input-response"] }`; `error` → `Promise.reject(new TypeError("fetch failed"))`. URL khác gọi fetch gốc. Bỏ qua stub khi `process.env.TURNSTILE_LIVE === "1"`. Đăng ký trong `vite.config.mts`.

- [ ] **Step 3: Viết test thất bại `captcha.test.ts`** (theo khuôn `signIn.test.ts`: `vi.mock("@/db", …)`, `warmUpServer`, IP riêng mỗi test):

```ts
describe.each([
  ["sign-up", SIGN_UP, { name: "Lan", email: "cap-up@example.com", password: PASSWORD }],
  ["sign-in", SIGN_IN, { email: "cap-in@example.com", password: PASSWORD }],
  ["request-password-reset", REQUEST_RESET, { email: "cap-reset@example.com" }],
])("captcha trên %s", (_name, path, body) => {
  test("missing header → 400 MISSING_RESPONSE, siteverify not called", …)
    // expect(res.status).toBe(400); expect(res.body.code).toBe("MISSING_RESPONSE"); expect(captchaStub.calls).toHaveLength(0)
  test("rejected token → 403 VERIFICATION_FAILED", …) // captchaStub.mode = "fail"
  test("Cloudflare unreachable → 500 UNKNOWN_ERROR (fail-closed)", …) // captchaStub.mode = "error"
  test("valid token is forwarded with the client IP", …)
    // status !== 400/403/500; captchaStub.calls[0] = { response: TEST_CAPTCHA_TOKEN, remoteip: <ip của test> }
})
test("failed captcha does not count as a wrong password", …)
  // tạo user đã xác minh; mode="fail", gửi 10 lần sign-in sai mật khẩu → đều 403;
  // mode="pass", đăng nhập đúng → 200 (không bị SIGN_IN_THROTTLED/ACCOUNT_LOCKED)
test("rate limit by IP runs before siteverify", …)
  // 21 lần sign-in cùng IP không header → lần 21 là 429; captchaStub.calls vẫn rỗng
describe("captchaOptions", () => {
  test("production checks hostname of CORS_ORIGIN", …)
    // captchaOptions({ TURNSTILE_SECRET_KEY: "s", CORS_ORIGIN: "https://tox.io.vn", isProduction: true }).allowedHostnames → ["tox.io.vn"]
  test("non-production does not check hostname", …) // allowedHostnames undefined
  test("uses the default endpoints and cloudflare-turnstile provider", …)
    // provider === "cloudflare-turnstile"; endpoints undefined
})
```

- [ ] **Step 4: Chạy để thấy fail**: `cd backend && pnpm vitest run src/api/auth/__tests__/captcha.test.ts`. Expected: FAIL (không có `captcha.ts`, request đi tiếp không bị 400).

- [ ] **Step 5: Implement** `captcha.ts` (`captchaOptions`, `CAPTCHA_HEADER`), thêm `captcha(captchaOptions(env))` vào `plugins` trong `auth.ts` (trước `verifyEmailWithPassword()`), kèm chú thích tiếng Việt: chạy sau rate limit IP, trước before hook. Cập nhật `helpers.ts` (`.set(CAPTCHA_HEADER, TEST_CAPTCHA_TOKEN)`) và các chỗ `.post(...)` trực tiếp đã liệt kê.

- [ ] **Step 6: Viết `captchaLive.test.ts`**: `describe.skipIf(process.env.TURNSTILE_LIVE !== "1")`; gọi thẳng `cloudflareTurnstile`-tương đương bằng `fetch` tới siteverify với `secret` luôn pass + response `XXXX.DUMMY.TOKEN.XXXX` → `success: true`; secret luôn fail → `success: false`. (Kiểm tra key test và hợp đồng siteverify, không qua server.)

- [ ] **Step 7: Chạy toàn bộ test backend**: `cd backend && pnpm test && pnpm check && pnpm build`. Expected: tất cả PASS, biome sạch, `captchaLive` bị skip.

- [ ] **Step 8: Commit**: `git commit -m "Auth: bắt CAPTCHA Turnstile cho đăng ký, đăng nhập, xin link đặt lại"` (kèm dòng Co-Authored-By).

---

### Task 2: Web: phần dùng chung (`useCaptcha`, `CaptchaField`, thông điệp lỗi, mock test)

**Files:**
- Create: `web/src/shared/lib/use-captcha.ts`, `web/src/shared/lib/use-captcha.test.ts`
- Create: `web/src/shared/ui/captcha-field.tsx`, `web/src/shared/ui/captcha-field.test.tsx`
- Create: `web/src/shared/config/turnstile-mock.tsx`
- Modify: `web/src/shared/config/env.ts` (`VITE_TURNSTILE_SITE_KEY: z.string().min(1).default('1x00000000000000000000AA')`)
- Modify: `web/src/shared/config/test-setup.ts` (`vi.mock('@marsidev/react-turnstile', () => import('./turnstile-mock'))`)
- Modify: `web/src/shared/lib/auth-api.ts` + `auth-api.test.ts`, `web/src/shared/lib/index.ts`, `web/src/shared/ui/index.ts`
- Modify: `web/package.json` (`pnpm add @marsidev/react-turnstile`, pin chính xác phiên bản)

**Interfaces:**
- Produces (`shared/lib`):
  - `CAPTCHA_HEADER = 'x-captcha-response'`, `captchaHeaders(token: string): Record<string, string>`
  - `CAPTCHA_FAILED_MESSAGE`, `CAPTCHA_UNAVAILABLE_MESSAGE`, `CAPTCHA_LOAD_FAILED_MESSAGE` (copy ở Global Constraints)
  - `toCaptchaErrorMessage(err: unknown): string | null`: `MISSING_RESPONSE` | `VERIFICATION_FAILED` → `CAPTCHA_FAILED_MESSAGE`; `UNKNOWN_ERROR` → `CAPTCHA_UNAVAILABLE_MESSAGE`; còn lại `null`.
  - `toAuthErrorMessage(err, fallback)` đổi thành: `toCaptchaErrorMessage(err) ?? (isRateLimited ? RATE_LIMITED_MESSAGE : fallback)`.
  - `useCaptcha(): Captcha` với `interface Captcha { token: string | null; loadFailed: boolean; reset(): void; widget: CaptchaWidgetBinding }` — `widget` là `{ ref, onSuccess, onExpire, onError }` để `CaptchaField` trải vào `<Turnstile>`; `reset()` đặt `token = null` rồi gọi `ref.current?.reset()`.
- Produces (`shared/ui`): `CaptchaField({ captcha }: { captcha: Captcha })` — render `<Turnstile siteKey={env.VITE_TURNSTILE_SITE_KEY} options={{ appearance: 'interaction-only', refreshExpired: 'auto', language: 'vi' }} {...captcha.widget} />` và `FormAlert` với `CAPTCHA_LOAD_FAILED_MESSAGE` khi `loadFailed`.
- Produces (test): `turnstile-mock.tsx` export `Turnstile` (forwardRef, `useImperativeHandle` → `{ reset }`) và `turnstileMock`: `{ autoSolve: boolean (mặc định true); solve(token?: string): void; expire(): void; fail(): void; resetCount: number; reset(): void /* đưa về mặc định, gọi trong beforeEach của test-setup */ }`. Khi `autoSolve`, mount và mỗi lần `reset()` gọi `onSuccess('test-captcha-token-<n>')` (n tăng dần) trong `useEffect`/microtask.

- [ ] **Step 1: Viết test thất bại**:

```ts
// auth-api.test.ts
test.each([
  [{ status: 400, code: 'MISSING_RESPONSE' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 403, code: 'VERIFICATION_FAILED' }, CAPTCHA_FAILED_MESSAGE],
  [{ status: 500, code: 'UNKNOWN_ERROR' }, CAPTCHA_UNAVAILABLE_MESSAGE],
  [{ status: 500, code: 'INTERNAL_SERVER_ERROR' }, null],
  [{ status: 429 }, null],
  [undefined, null],
])('toCaptchaErrorMessage(%o) is %s', …)
test('toAuthErrorMessage prefers the captcha message', …) // 403 VERIFICATION_FAILED → CAPTCHA_FAILED_MESSAGE, không phải fallback
test('captchaHeaders puts the token in x-captcha-response', …)

// use-captcha.test.ts (renderHook)
test('token is null until the widget solves, then set', …)
test('expire clears the token', …)          // onExpire → token null
test('error sets loadFailed and clears the token', …)
test('reset clears the token and resets the widget', …) // ref.current.reset được gọi đúng 1 lần

// captcha-field.test.tsx (dùng turnstileMock)
test('shows the load-failed alert when the widget errors', …) // turnstileMock.fail() → getByRole('alert') có CAPTCHA_LOAD_FAILED_MESSAGE
test('passes the site key and interaction-only options', …)
```

- [ ] **Step 2: Chạy để thấy fail**: `cd web && pnpm vitest run src/shared`. Expected: FAIL (module chưa có).

- [ ] **Step 3: Implement** các file theo Interfaces. Cài dependency. Đọc `docs/design/DESIGN.md` trước khi viết `CaptchaField`.

- [ ] **Step 4: Chạy**: `cd web && pnpm test && pnpm typecheck && pnpm lint && pnpm arch && pnpm check:tokens`. Expected: PASS (test form cũ vẫn pass vì mock tự giải token).

- [ ] **Step 5: Commit**: `git commit -m "Web: useCaptcha và CaptchaField dùng chung cho Turnstile"`.

---

### Task 3: Web: gắn CAPTCHA vào `/login`, `/register`, `/forgot-password`

**Files:**
- Modify: `web/src/features/sign-in/model/use-sign-in.ts`, `ui/sign-in-form.tsx`, `ui/sign-in-form.test.tsx`
- Modify: `web/src/features/sign-up/model/use-sign-up.ts`, `model/errors.ts`, `ui/sign-up-form.tsx`, `ui/sign-up-form.test.tsx`
- Modify: `web/src/features/forgot-password/model/use-request-password-reset.ts`, `ui/forgot-password-form.tsx`, `ui/forgot-password-form.test.tsx`
- Modify: `web/src/features/sign-in/model/errors.ts` (+ test)

**Interfaces:**
- Consumes: `useCaptcha`, `CaptchaField`, `captchaHeaders`, `toCaptchaErrorMessage` (Task 2); `turnstileMock` (Task 2).
- Produces: biến của mutation đổi thành `{ ...values, captchaToken: string }` cho cả ba hook; gọi Better Auth với `fetchOptions: { headers: captchaHeaders(captchaToken) }`.

- [ ] **Step 1: Viết test thất bại** — cùng một bộ cho mỗi form (tên nút gửi theo form: `Đăng nhập`, `Đăng ký`/nhãn hiện có, nút của forgot-password):

```tsx
test('submit is disabled with the pending label until captcha solves', …)
  // turnstileMock.autoSolve = false; nút có tên 'Đang kiểm tra bảo mật…' và disabled;
  // act(() => turnstileMock.solve('tok-a')) → nút bật lại với nhãn thường
test('sends the captcha token in x-captcha-response', …)
  // gọi API mock với expect.objectContaining({ fetchOptions: { headers: { 'x-captcha-response': 'test-captcha-token-1' } } })
test('resets the widget after a failed submit', …)
  // API trả lỗi → turnstileMock.resetCount === 1; lần gửi sau dùng 'test-captcha-token-2'
test('resets the widget after a successful submit', …) // resetCount === 1
test('shows the captcha message on 403 VERIFICATION_FAILED', …) // FormAlert = CAPTCHA_FAILED_MESSAGE
test('two synchronous clicks send one request', …) // giữ/viết lại test hiện có, vẫn pass
```

Thêm vào `sign-in/model/errors.test.ts`: `{ status: 403, code: 'VERIFICATION_FAILED' }` → `{ kind: 'message', message: CAPTCHA_FAILED_MESSAGE }`; `{ status: 500, code: 'UNKNOWN_ERROR' }` → `CAPTCHA_UNAVAILABLE_MESSAGE`. Thêm vào `sign-up/model/errors.test.ts`: cùng hai mã → `{ field: null, message: … }`.

- [ ] **Step 2: Chạy để thấy fail**: `cd web && pnpm vitest run src/features`. Expected: FAIL.

- [ ] **Step 3: Implement**:
  - Mỗi form: `const captcha = useCaptcha()`; `busy` giữ nguyên; nút `disabled={busy || !captcha.token}`; nhãn: `busy` → nhãn pending hiện có, `!captcha.token` → `Đang kiểm tra bảo mật…`, còn lại nhãn thường. `<CaptchaField captcha={captcha} />` đặt ngay trên nút gửi.
  - Trong `onSubmit`: chụp `captcha.token` lúc gửi, truyền vào `mutateAsync({ ...values, captchaToken })`, gọi `captcha.reset()` trong `finally` của lần gọi mutation (cả thành công lẫn lỗi), trước `onSignedIn`.
  - `toSignInError` và `toSignUpErrorMessage`: kiểm tra `toCaptchaErrorMessage(err)` trước các nhánh khác. `toForgotPasswordError` đã đi qua `toAuthErrorMessage` nên tự có.

- [ ] **Step 4: Chạy**: `cd web && pnpm test && pnpm typecheck && pnpm lint && pnpm arch && pnpm check:tokens && pnpm build`. Expected: PASS.

- [ ] **Step 5: Thử tay**: chạy backend + web local (`pnpm dev` ở hai thư mục), đăng nhập/đăng ký/quên mật khẩu với key test; đặt `VITE_TURNSTILE_SITE_KEY=2x00000000000000000000AB` (luôn chặn) thì thấy form không gửi được và báo lỗi. Ghi lại kết quả trong mô tả PR.

- [ ] **Step 6: Commit**: `git commit -m "Web: gửi token Turnstile ở đăng nhập, đăng ký, quên mật khẩu"`.

---

### Task 4: Deploy, CI và tài liệu

**Files:**
- Modify: `web/Dockerfile` (`ARG VITE_TURNSTILE_SITE_KEY` + `ENV`), `.github/workflows/ci.yml:145` (`VITE_TURNSTILE_SITE_KEY=${{ vars.TURNSTILE_SITE_KEY }}`), `deploy/README.md` (bước tạo widget Turnstile cho `tox.io.vn`, đặt biến repo `TURNSTILE_SITE_KEY` và `TURNSTILE_SECRET_KEY` trong `/srv/tox/backend.env`)
- Modify: `docs/architecture/auth.md` (sơ đồ 3.1, bảng 3.3 hai dòng, mục 6.2 "đã triển khai" + mã lỗi thật + directive CSP cho AUTH-51, mục 7 đánh đổi đốt lượt, lịch sử)
- Modify: `docs/tasks/auth.md` (AUTH-12 `[x]` kèm ghi chú lệch: bắt mọi lần đăng nhập, không siết rate limit đăng ký, CSP để AUTH-51; gỡ "chưa có CAPTCHA" ở AUTH-13/15/16/17; dòng lịch sử 02/12/2026)
- Modify: `CLAUDE.md` (thêm `useCaptcha`, `CaptchaField`, `captchaHeaders`, `toCaptchaErrorMessage` vào danh sách đã dùng chung)
- Modify: `docs/superpowers/specs/2026-12-02-auth-12-turnstile-design.md` (sửa tên mã lỗi theo Global Constraints)

- [ ] **Step 1: Sửa các file trên.** `deploy/README.md` cảnh báo: phải đặt biến repo `TURNSTILE_SITE_KEY` và `TURNSTILE_SECRET_KEY` trên VPS **trước khi merge**; thiếu site key thì bundle dùng key test, token của nó bị secret thật từ chối → mọi đăng ký/đăng nhập bị 403.
- [ ] **Step 2: Kiểm tra**: `cd backend && pnpm test` và `cd web && pnpm test` vẫn pass; xem lại link mục lục trong `auth.md` còn đúng.
- [ ] **Step 3: Commit**: `git commit -m "Docs: AUTH-12 xong; deploy và CI cho Turnstile"`.
