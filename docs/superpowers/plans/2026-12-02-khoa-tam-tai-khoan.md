# Khóa tạm theo tài khoản (AUTH-16) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Giới hạn đăng nhập sai theo email (chờ tăng dần từ lần sai thứ 5, khóa 15 phút ở lần thứ 10), báo rõ trên
`/login`, và đặt thời gian phản hồi tối thiểu cho đăng ký và quên mật khẩu.

**Architecture:** Bộ đếm trong bộ nhớ (`signInThrottle.ts`), gắn vào before/after hook của Better Auth cho
`/sign-in/email`; before hook từ chối trước khi băm mật khẩu. `onPasswordReset` xóa bộ đếm. Một middleware Express hoãn
phản hồi của `/request-password-reset` và `/sign-up/email` tới một ngưỡng tối thiểu. Web đọc mã lỗi mới và hiện câu báo.

**Tech Stack:** Express 5, Better Auth 1.7.29, Vitest + supertest + PGlite (backend); React, TanStack Query, Testing
Library (web).

**Spec:** `docs/superpowers/specs/2026-12-02-khoa-tam-tai-khoan-design.md`

## Global Constraints

- Email chuẩn hóa: `trim().toLowerCase()`; chỉ xét chuỗi ≤ 254 ký tự có `@` (cùng quy tắc `beforeRequestReset`).
- Ngưỡng: chờ từ lần sai thứ 5, thời gian chờ `2^(failures-5)` giây (1, 2, 4, 8, 16); khóa ở lần sai thứ 10, 15 phút
  (900 000 ms); sai cách nhau > 15 phút thì reset; hết khóa thì `failures = 0`.
- Từ lần thử thứ 5 (`failures + inFlight ≥ 5`) chỉ một lần thử chạy tại một thời điểm.
- Mã lỗi: `SIGN_IN_THROTTLED`, `ACCOUNT_LOCKED`; status 429; body có `retryAfter` (giây, số nguyên ≥ 1); header
  `Retry-After`.
- Câu web (nguyên văn):
  - Chờ: `Bạn nhập sai nhiều lần. Vui lòng chờ ${seconds} giây rồi thử lại.`
  - Khóa: `Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Thử lại sau ${minutes} phút hoặc đặt lại mật khẩu.`, link
    "Đặt lại mật khẩu" tới `ROUTES.forgotPassword`.
- Log không chứa email đầy đủ (chỉ domain) hay mật khẩu.
- Web: theo `docs/design/DESIGN.md`, chỉ semantic token, `pnpm check:tokens` phải pass; không copy-paste (CLAUDE.md).
- Backend: `pnpm check` (biome) và `pnpm test` pass; tsc không lỗi (`pnpm build` chạy `tsc`).

## Review Focus

- Endpoint ném lỗi không phải `APIError` (DB lỗi) → after hook không chạy; `inFlight` phải tự hết, email không bị kẹt
  "throttled" mãi. Test ở Task 1 (`stale in-flight expires`).
- Body sai kiểu (`email` là số, thiếu `password`) → Better Auth trả 400, không tính là sai, không giữ chỗ. Test ở Task 2.
- Email viết hoa/có khoảng trắng → cùng bộ đếm với bản chuẩn hóa. Test ở Task 2.
- Đang khóa mà nhập đúng mật khẩu → vẫn 429 và không gọi `verifyPassword`. Test ở Task 2.
- `retryAfter` thiếu hoặc không phải số ở web (lỗi proxy, bản backend cũ) → vẫn hiện câu có số hợp lệ (tối thiểu 1). Test
  ở Task 4.

---

### Task 1: Bộ đếm `signInThrottle`

**Files:**
- Create: `backend/src/api/auth/signInThrottle.ts`
- Test: `backend/src/api/auth/__tests__/signInThrottle.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type SignInOutcome = "failure" | "success" | "aborted";
  export type BeginResult = { blocked: false } | { blocked: "throttled" | "locked"; retryAfter: number };
  export interface SignInThrottle {
  	begin(email: string): BeginResult;
  	end(email: string, outcome: SignInOutcome): void;
  	clear(email: string): void;
  }
  export function createSignInThrottle(opts?: { now?: () => number; maxEntries?: number; inFlightTtlMs?: number }): SignInThrottle;
  export const signInThrottle: SignInThrottle; // singleton cho app, now = () => Date.now()
  ```
  Mọi hàm tự chuẩn hóa email (`trim().toLowerCase()`).

- [ ] **Step 1: Viết test thất bại** (đồng hồ giả `let t = 0; const now = () => t;`), mỗi test một tình huống:
  - `first four failures are not throttled`: 4 lần `begin`→`end(failure)`, lần 5 `begin` → `{ blocked: false }`.
  - `backoff after 5th..9th failure`: sau failure thứ k (5…9), `begin` ngay → `throttled`, `retryAfter = 2^(k-5)`;
    tiến `t` đúng `2^(k-5)*1000` → `{ blocked: false }`.
  - `10th failure locks for 15 minutes`: sau failure 10, `begin` → `{ blocked: "locked", retryAfter: 900 }`; `t += 899_000`
    → `locked`, `retryAfter: 1`; `t += 1_000` → `{ blocked: false }` và 4 lần sai tiếp theo không bị chờ.
  - `failures older than 15 minutes reset`: 4 lần sai, `t += 900_001`, thêm 4 lần sai → không bị chờ.
  - `success clears`, `clear clears`: 9 lần sai rồi `end(success)`/`clear` → `begin` không bị chặn, đếm lại từ 0.
  - `aborted does not count`: 10 lần `begin`→`end(aborted)` → không bị chặn.
  - `parallel attempts on fresh email: only 5 pass`: 20 lần `begin` không `end` → đúng 5 `{ blocked: false }`, 15
    `{ blocked: "throttled", retryAfter: 1 }`.
  - `stale in-flight expires`: 5 lần `begin` không `end`, `t += inFlightTtlMs` (mặc định 30 000) → `begin` không bị chặn.
  - `email is normalized`: `" A@X.com "` và `"a@x.com"` chung bộ đếm.
  - `maxEntries evicts oldest unlocked entry`: `maxEntries: 2`, email a bị khóa, b, c mỗi email 1 lần sai → a vẫn
    `locked`; b bị bỏ (b `begin` sau 4 lần sai nữa vẫn không bị chờ — tức đếm lại).
- [ ] **Step 2: Chạy, xác nhận FAIL.** `cd backend && pnpm vitest run src/api/auth/__tests__/signInThrottle.test.ts` →
  lỗi không import được module.
- [ ] **Step 3: Viết `signInThrottle.ts`.** Trạng thái mỗi email:
  `{ failures, lastFailureAt, lockedUntil, inFlight: number[] /* mốc begin */ }`. Map giữ thứ tự chèn → bỏ entry cũ nhất
  không khóa khi vượt `maxEntries` (mặc định 100 000). Mỗi lần gọi: bỏ mốc `inFlight` cũ hơn `inFlightTtlMs`; entry không
  khóa (hoặc đã hết khóa), `inFlight` rỗng, `lastFailureAt` cũ hơn 15 phút thì coi như mới. Dọn dẹp toàn Map tối đa mỗi
  60 giây một lần (theo `now`). Quy tắc `begin`/`end` theo spec §4.2 (bản đã sửa: `n ≥ 5` và `inFlight > 0` →
  `throttled` 1s). `end` khi không có mốc `inFlight` nào (đã hết hạn) vẫn ghi `failure` nhưng không trừ âm.
- [ ] **Step 4: Chạy test, PASS.** Lệnh như Step 2.
- [ ] **Step 5: Commit** `Auth: bộ đếm đăng nhập sai theo email (chờ tăng dần, khóa tạm)`.

### Task 2: Gắn bộ đếm vào `/sign-in/email`, mở khóa khi đặt lại mật khẩu

**Files:**
- Modify: `backend/src/api/auth/hooks.ts` (before hook thêm nhánh sign-in; đổi `signUpAfterHook` thành `authAfterHook`
  phân nhánh theo path)
- Modify: `backend/src/api/auth/auth.ts` (`hooks.after: authAfterHook`; comment rule `/sign-in/email` bỏ "để cho AUTH-16")
- Modify: `backend/src/api/auth/resetPassword.ts` (`onPasswordReset` gọi `signInThrottle.clear(resetUser.email)`)
- Test: `backend/src/api/auth/__tests__/signInLockout.test.ts` (file mới, cùng khung `vi.mock("@/db")`/`warmUpServer`
  như `signIn.test.ts`; mỗi test một IP và email riêng)

**Interfaces:**
- Consumes: `signInThrottle` (Task 1).
- Produces: `export const authAfterHook` (thay `signUpAfterHook`); lỗi 429 dạng
  `{ code: "SIGN_IN_THROTTLED" | "ACCOUNT_LOCKED", message: string, retryAfter: number }` + header `Retry-After`.

- [ ] **Step 1: Viết test thất bại.** Tiến thời gian bằng `vi.spyOn(Date, "now").mockImplementation(() => base + offset)`
  (singleton đọc `Date.now()` lúc gọi; `restoreMocks` tự gỡ). Helper trong file: `failTimes(ip, email, n)` gửi `n` lần sai,
  tiến `offset` 20 giây trước mỗi lần (đủ qua mọi thời gian chờ ≤ 16s).
  - `locks after 10 failures, even with the right password`: tạo user đã xác minh, `failTimes(…, 10)`, đăng nhập đúng →
    429, `body.code === "ACCOUNT_LOCKED"`, `body.retryAfter === 900`, `headers["retry-after"] === "900"`; không có cookie
    session.
  - `throttles the 6th attempt right after the 5th failure`: 5 lần sai không tiến thời gian ở lần cuối, thử ngay → 429
    `SIGN_IN_THROTTLED`, `retryAfter === 1`.
  - `unknown email gets the same sequence`: chạy cùng chuỗi trên email có tài khoản và email không có → mảng
    `[status, body.code, body.retryAfter]` giống nhau ở mọi bước.
  - `blocked attempt does not verify the password`: sau khi khóa, `vi.spyOn(passwordModule, "verifyPassword")` (import
    `* as passwordModule from "@/api/auth/password"`) → không được gọi. Nếu spy không bắt được do Better Auth giữ tham
    chiếu, thay bằng đo: request bị khóa không gọi `findUserByEmail` — builder chọn cách bắt được và ghi lý do.
  - `password reset unlocks`: khóa, xin link + đặt lại mật khẩu (helpers `requestReset`, `latestResetToken`,
    `resetPassword`), đăng nhập bằng mật khẩu mới → 200.
  - `right password on unverified account clears the counter`: 9 lần sai trên user chưa xác minh, đúng mật khẩu → 403
    `EMAIL_NOT_VERIFIED`; tiếp 4 lần sai → không có 429.
  - `success clears the counter`: 9 lần sai, đúng → 200; 4 lần sai tiếp → không 429.
  - `normalized email shares the counter`: 10 lần sai với `" In-Case@Example.com "` → đăng nhập `in-case@example.com`
    → 429 `ACCOUNT_LOCKED`.
  - `malformed body is not counted`: 12 lần gửi `{ email, password: 123 }` → 400 mỗi lần; sau đó đăng nhập đúng → 200.
- [ ] **Step 2: Chạy, xác nhận FAIL.** `cd backend && pnpm vitest run src/api/auth/__tests__/signInLockout.test.ts` → các
  test khóa nhận 401 thay vì 429.
- [ ] **Step 3: Sửa `hooks.ts`.**
  - `beforeSignIn(ctx)`: `POST` + `ctx.path === "/sign-in/email"`; kiểm tra email như `beforeRequestReset` (tách hàm
    dùng chung `isPlausibleEmail(value: unknown): value is string` cho cả hai). Bị chặn → `logger.warn({ domain }, …)`,
    `throw new APIError("TOO_MANY_REQUESTS", { code, message, retryAfter }, { "Retry-After": String(retryAfter) })`
    (kiểm tra chữ ký `APIError` của 1.7.29 cho tham số header; không có thì đặt qua `ctx.setHeader` trước khi ném).
    `message` tiếng Anh ngắn, web không hiển thị. Cho qua → `pendingSignIns.set(ctx.context, normalizedEmail)` (WeakMap
    mới, cùng lý do khóa như `pendingReplaces`).
  - `authAfterHook`: path `/sign-up/email` → logic cũ của `signUpAfterHook`; path `/sign-in/email` → lấy và xóa email đã
    ghi nhớ, phân loại theo spec §4.3 (`INVALID_EMAIL_OR_PASSWORD` → failure; không lỗi hoặc `EMAIL_NOT_VERIFIED` →
    success; còn lại → aborted). Mã lỗi đọc từ `returned.body?.code`.
  - Sửa mọi chỗ import `signUpAfterHook` (auth.ts, test nếu có).
- [ ] **Step 4: Sửa `onPasswordReset`** gọi `signInThrottle.clear(resetUser.email)` ở đầu hàm.
- [ ] **Step 5: Chạy file test mới, PASS;** rồi `cd backend && pnpm test` toàn bộ (signIn, signUp, resetPassword cũ vẫn
  pass).
- [ ] **Step 6: Commit** `Auth: chờ tăng dần và khóa tạm khi đăng nhập sai, mở khóa bằng đặt lại mật khẩu`.

### Task 3: Thời gian phản hồi tối thiểu cho đăng ký và quên mật khẩu

**Files:**
- Create: `backend/src/api/auth/minResponseTime.ts`
- Modify: `backend/src/server.ts` (mount trước `toNodeHandler(auth)`)
- Test: `backend/src/api/auth/__tests__/minResponseTime.test.ts`

**Interfaces:**
- Produces: `export function minResponseTime(floors: Record<string, number>, now?: () => number): RequestHandler` — khóa
  là đường dẫn đầy đủ (`/api/v1/auth/sign-up/email`), chỉ áp cho `POST`; ngưỡng ≤ 0 thì bỏ qua.
  `export const AUTH_RESPONSE_FLOORS_MS` (giá trị sau khi đo).

- [ ] **Step 1: Viết test thất bại** trên một app Express nhỏ (không cần DB):
  - `delays a fast response to the floor`: floor 200 ms, handler trả ngay → thời gian đo ≥ 200 ms, body/status nguyên vẹn.
  - `applies to error responses too`: handler trả 429 JSON → vẫn ≥ 200 ms, status 429.
  - `does not delay beyond a slow handler`: handler chờ 300 ms, floor 100 → tổng < 400 ms.
  - `ignores other paths and GET`: GET cùng path và POST path khác → < 50 ms.
- [ ] **Step 2: Chạy, FAIL.** `cd backend && pnpm vitest run src/api/auth/__tests__/minResponseTime.test.ts`.
- [ ] **Step 3: Viết middleware.** Bọc `res.writeHead` + `res.end` (Better Auth `toNodeHandler` gọi cả hai): giữ lời gọi
  lại tới khi `start + floor`, rồi phát lần lượt. Dùng `setTimeout(...).unref()` không cần; đơn giản `setTimeout`.
- [ ] **Step 4: Chạy test, PASS.**
- [ ] **Step 5: Đo ngưỡng.** Viết script tạm (không commit) gọi `app` qua supertest với `HIBP_ENABLED=true` và
  `NODE_ENV=development` nếu có mạng, 30 lần mỗi nhánh: `/request-password-reset` email có/không có tài khoản;
  `/sign-up/email` email mới/đã xác minh/chưa xác minh. Đặt `AUTH_RESPONSE_FLOORS_MS` = p95 nhánh chậm nhất, làm tròn lên
  100 ms (gợi ý ban đầu 300 và 1 000). Không có mạng tới HIBP thì đo với HIBP tắt và cộng 300 ms cho đăng ký, ghi rõ.
- [ ] **Step 6: Mount trong `server.ts`** ngay trước `app.all("/api/v1/auth/*splat", …)`:
  `app.use(minResponseTime(env.isTest ? {} : AUTH_RESPONSE_FLOORS_MS))`. `cd backend && pnpm test` toàn bộ PASS.
- [ ] **Step 7: Commit** `Auth: thời gian phản hồi tối thiểu cho đăng ký và xin link đặt lại mật khẩu`.

### Task 4: Web báo chờ và khóa ở `/login`

**Files:**
- Modify: `web/src/shared/lib/auth-api.ts` (`AuthApiError.retryAfter?: number`; `throwIfAuthError` chuyển tiếp)
- Modify: `web/src/shared/lib/auth-api.test.ts`
- Modify: `web/src/shared/ui/form-alert.tsx` + `form-alert.test.tsx` (thêm prop `action?: ReactNode` hiện sau câu báo)
- Modify: `web/src/features/sign-in/model/errors.ts` + `errors.test.ts`
- Modify: `web/src/features/sign-in/ui/sign-in-form.tsx` + `sign-in-form.test.tsx`

**Interfaces:**
- Consumes: lỗi 429 của Task 2 (`code`, `retryAfter` trong body; header `Retry-After`).
- Produces: `SignInErrorView` thêm `{ kind: 'locked'; minutes: number }`; `FormAlert({ children: string, action?: ReactNode })`.

- [ ] **Step 1: Kiểm tra `authClient` trả gì** cho lỗi 429 có body `{ code, message, retryAfter }`: viết test nhỏ trong
  `auth-api.test.ts` hoặc đọc mã better-fetch đã cài. Nếu `error` có `retryAfter` thì `throwIfAuthError` nhận
  `{ code?, status, retryAfter? }`; nếu không thì bỏ prop header và ghi lý do (web chỉ có body).
- [ ] **Step 2: Viết test thất bại.**
  - `auth-api.test.ts`: `throwIfAuthError({ code: 'ACCOUNT_LOCKED', status: 429, retryAfter: 900 })` ném object có
    `retryAfter: 900`; `retryAfter` không phải số thì không có trường đó.
  - `errors.test.ts`:
    - `{ code: 'ACCOUNT_LOCKED', status: 429, retryAfter: 900 }` → `{ kind: 'locked', minutes: 15 }`;
      `retryAfter: 61` → `minutes: 2`; thiếu `retryAfter` → `minutes: 1`.
    - `{ code: 'SIGN_IN_THROTTLED', status: 429, retryAfter: 4 }` → message `Bạn nhập sai nhiều lần. Vui lòng chờ 4 giây
      rồi thử lại.`; thiếu/`'abc'` → `chờ 1 giây`.
    - `{ status: 429 }` → `RATE_LIMITED_MESSAGE` (giữ test cũ).
  - `form-alert.test.tsx`: có `action` thì hiện trong cùng `role="alert"`.
  - `sign-in-form.test.tsx`: mock trả lỗi `ACCOUNT_LOCKED` 900 → alert chứa câu khóa với `15 phút` và link "Đặt lại mật
    khẩu" có `href="/forgot-password"`; `SIGN_IN_THROTTLED` 4 → câu chờ `4 giây`.
- [ ] **Step 3: Chạy, FAIL.** `cd web && pnpm vitest run src/shared src/features/sign-in`.
- [ ] **Step 4: Cài đặt.** `toSignInError`: `retryAfter` hợp lệ khi là số hữu hạn > 0, nếu không coi là 1;
  `minutes = Math.max(1, Math.ceil(retryAfter / 60))`. Câu theo Global Constraints, đặt trong `model/errors.ts`. Form: state
  lỗi lưu `SignInErrorView` (hoặc thêm state `locked`) và render `<FormAlert action={<Link to={ROUTES.forgotPassword}>Đặt lại
  mật khẩu</Link>}>…</FormAlert>`. Link dùng style link sẵn có của form.
- [ ] **Step 5: Chạy, PASS;** rồi `cd web && pnpm test && pnpm check:tokens && pnpm lint` (nếu có script lint; xem
  `web/package.json`).
- [ ] **Step 6: Commit** `Web: báo chờ và tạm khóa khi đăng nhập sai nhiều lần`.

### Task 5: Cập nhật tài liệu

**Files:**
- Modify: `docs/architecture/auth.md` (mục 3.1 sơ đồ: thêm bước kiểm tra bộ đếm trước khi tìm account và nhánh 429; mục
  3.2: bỏ "tài khoản bị khóa" khỏi danh sách dùng câu chung, ghi quyết định B và lý do; mục 3.3: bảng ghi đã triển khai,
  chưa CAPTCHA, lưu bộ nhớ, tối đa 5 lần đoán song song; mục 6 và 7 phần "việc để lại": thời gian phản hồi đã làm đều,
  kèm số đo Task 3; lịch sử thay đổi)
- Modify: `docs/tasks/auth.md` (AUTH-16 `[x]` + ghi lệch: chưa CAPTCHA, bộ nhớ; lịch sử)
- Modify: `CLAUDE.md` nếu `FormAlert` đổi chữ ký (ghi `action`).

- [ ] **Step 1: Sửa các file trên.**
- [ ] **Step 2: Kiểm tra link nội bộ** trong hai file docs vẫn trỏ đúng anchor (`grep -n "](#\|auth.md#" docs/...`).
- [ ] **Step 3: Commit** `Docs: AUTH-16 xong`.
