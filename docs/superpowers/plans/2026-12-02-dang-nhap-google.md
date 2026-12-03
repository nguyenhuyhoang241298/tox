# Đăng nhập Google và liên kết an toàn (AUTH-31, AUTH-32) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nút "Tiếp tục với Google" ở `/login`, `/register`; backend bật Google khi có biến môi trường và chỉ tự gộp tài khoản theo phương án chặt (`email_verified` + email TOX đã xác minh + `@gmail.com`/`hd`).

**Architecture:** Better Auth `socialProviders.google` (luồng chuyển hướng, PKCE). Quy tắc gộp nằm trong hàm thuần `googleUserInfoGate` gắn vào `user.validateUserInfo`; không đặt `trustedProviders`. Web gọi `authClient.signIn.social` qua `useMutation` trong feature `google-sign-in`; lỗi callback quay về `/login?error=<mã>`.

**Tech Stack:** Better Auth 1.7.29 (pin), Express, Vitest + supertest + PGlite (backend); React, TanStack Query, react-router, Vitest + Testing Library (web).

**Spec:** [docs/superpowers/specs/2026-12-02-dang-nhap-google-design.md](../specs/2026-12-02-dang-nhap-google-design.md)

## Global Constraints

- Better Auth giữ nguyên `1.7.29`, không thêm dependency.
- **Không** đặt `account.accountLinking.trustedProviders` (làm Better Auth bỏ qua `email_verified`).
- `accountLinking`: `enabled: true`, `requireLocalEmailVerified: true`, `allowDifferentEmails: false`.
- `account.encryptOAuthTokens: true`.
- Google chỉ bật khi có **cả** `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`; không bắt buộc ở production.
- Google: `prompt: "select_account"`, scope mặc định (`openid email profile`), không CAPTCHA.
- Rate limit `/sign-in/social`: `{ window: 60, max: 20 }`.
- Mã lỗi riêng của TOX: `google_email_not_verified` (tạo user mới), `account_not_linked` (tự gộp bị từ chối, trùng mã Better Auth dùng khi không gộp).
- Web: chỉ token ngữ nghĩa (`pnpm check:tokens` chặn mọi mã màu trong `.tsx`, kể cả SVG), nên logo Google dùng bản một màu `fill="currentColor"` (khác spec, vốn định dùng màu thương hiệu).
- Mọi gọi API qua `useMutation`, `disabled={mutation.isPending}`, nhãn chờ "Đang chuyển tới Google…", test hai `fireEvent.click` chỉ gửi một request.
- Thông điệp (copy cố định):
  - `account_not_linked`: "Email này đã có tài khoản TOX. Hãy đăng nhập bằng email và mật khẩu."
  - `google_email_not_verified`: "Email Google của bạn chưa được xác minh. Hãy xác minh với Google hoặc đăng ký bằng email."
  - `access_denied`: "Bạn đã hủy đăng nhập bằng Google."
  - khác: "Không đăng nhập được bằng Google. Vui lòng thử lại."
- Commit kết thúc bằng hai dòng attribution của phiên.

## Review Focus

- Mã lỗi lạ từ Better Auth/Google (`state_mismatch`, `invalid_code`, mã có chữ hoa) → thông điệp chung, không hiện `error_description` thô (tiếng Anh, do Google/URL kiểm soát). Test ở Task 4.
- `/login?error=…&redirectTo=/history`: xóa `error` khỏi URL nhưng giữ `redirectTo`. Test ở Task 4.
- Web và API khác origin ở local (5173 và 8080): `callbackURL`/`errorCallbackURL` phải là URL tuyệt đối của web (`window.location.origin`), nếu không Better Auth chuyển về cổng 8080. Test ở Task 3.
- `callbackURL` ngoài `trustedOrigins` bị backend từ chối (open redirect). Test ở Task 2.
- Liên kết thủ công sau này (AUTH-33) với email đuôi khác không bị quy tắc tự gộp chặn. Test ở Task 1.

---

### Task 1: Hàm kiểm tra `googleUserInfoGate` (BE)

**Files:**
- Create: `backend/src/api/auth/googleLinking.ts`
- Test: `backend/src/api/auth/__tests__/googleLinking.test.ts`

**Interfaces:**
- Produces:
  - `type GateInput = { email: string; action: "create-user" | "link-account" | "sign-in"; method: string; providerId?: string; profile?: Record<string, unknown>; manualLink: boolean }`
  - `function googleUserInfoGate(input: GateInput): { error: string; errorDescription?: string } | undefined`
  - `async function validateUserInfo(data: { user: { email?: string | null }; source: ValidateUserInfoSource }): Promise<ValidateUserInfoResult | undefined>` — adapter: đọc `getOAuthState()` (từ `better-auth/api`), `manualLink = Boolean(state?.link)`, gọi `googleUserInfoGate`. Kiểu `ValidateUserInfoSource`/`ValidateUserInfoResult` lấy từ `@better-auth/core` (hoặc `better-auth/types` nếu re-export; đối chiếu `node_modules`).

- [ ] **Step 1: Viết test thất bại** — các ca (`profile` là payload ID token):

```ts
const base = { method: "oauth", providerId: "google", manualLink: false } as const;
it("create-user: email_verified=true cho qua", () =>
  expect(googleUserInfoGate({ ...base, action: "create-user", email: "a@yahoo.com", profile: { email_verified: true } })).toBeUndefined());
it("create-user: email_verified=false từ chối", () =>
  expect(googleUserInfoGate({ ...base, action: "create-user", email: "a@gmail.com", profile: { email_verified: false } })?.error).toBe("google_email_not_verified"));
it("create-user: thiếu email_verified từ chối", ...same với profile: {} → "google_email_not_verified");
it("tự gộp @gmail.com đã xác minh cho qua", ...action "link-account", email "A@Gmail.com", profile {email_verified:true} → undefined);
it("tự gộp có hd cho qua", ...email "a@truong.edu.vn", profile {email_verified:true, hd:"truong.edu.vn"} → undefined);
it("tự gộp đuôi khác không hd từ chối", ...email "a@yahoo.com", profile {email_verified:true} → error "account_not_linked");
it("tự gộp email_verified=false từ chối kể cả gmail", ...→ "account_not_linked");
it("tự gộp hd rỗng coi như không có", ...email "a@yahoo.com", profile {email_verified:true, hd:""} → "account_not_linked");
it("liên kết thủ công đuôi khác cho qua", ...manualLink:true, email "a@yahoo.com", profile {email_verified:true} → undefined);
it("sign-in lại cho qua", ...action "sign-in", profile {email_verified:false} → undefined);
it("provider khác Google cho qua", ...providerId "github" → undefined);
it("method email-password cho qua", ...method "email-password", providerId undefined → undefined);
```

- [ ] **Step 2: Chạy test, phải FAIL** — `cd backend && pnpm vitest run src/api/auth/__tests__/googleLinking.test.ts` → lỗi không tìm thấy module.
- [ ] **Step 3: Viết `googleLinking.ts`** — so đuôi email sau khi `toLowerCase()` với `@gmail.com`; `hd` hợp lệ khi là chuỗi khác rỗng; `email_verified` chỉ nhận đúng `true` (không nhận chuỗi `"true"`, Google trả boolean trong ID token).
- [ ] **Step 4: Chạy lại, PASS.**
- [ ] **Step 5: Commit** — `feat(auth): AUTH-32 quy tắc tự gộp tài khoản Google`.

### Task 2: Bật Google trong Better Auth (BE + cấu hình)

**Files:**
- Modify: `backend/src/common/utils/envConfig.ts` (thêm `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: `z.string().min(1).optional()`, chuỗi rỗng coi như chưa đặt; xuất thêm `googleEnabled: boolean` trong `env`)
- Modify: `backend/src/api/auth/auth.ts`
- Modify: `backend/.env.template`, `deploy/backend.env.example`
- Test: `backend/src/common/utils/__tests__/envConfig.test.ts`, `backend/src/api/auth/__tests__/googleSignIn.test.ts`, `backend/src/api/auth/__tests__/googleDisabled.test.ts`

**Interfaces:**
- Consumes: `validateUserInfo` (Task 1).
- Produces: `POST /api/v1/auth/sign-in/social` với `{ provider: "google", callbackURL, errorCallbackURL, newUserCallbackURL }` trả `{ url, redirect: true }`.

- [ ] **Step 1: Test env thất bại** — trong `envConfig.test.ts`: có đủ hai biến → `googleEnabled` true (kiểm tra qua hàm dựng `env` hoặc thêm `googleEnabled` vào transform của `envSchema`, chọn transform để test được bằng `envSchema.safeParse`); thiếu một → false; `GOOGLE_CLIENT_ID=""` → false; production không có hai biến vẫn parse thành công.
- [ ] **Step 2: Test tích hợp thất bại** — `googleSignIn.test.ts`, đặt biến trước khi import server:

```ts
vi.hoisted(() => { process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com"; process.env.GOOGLE_CLIENT_SECRET = "test-secret"; });
vi.mock("@/db", () => import("@/test/testDb").then((m) => m.createTestDbModule()));
// beforeAll(warmUpServer, WARM_UP_TIMEOUT_MS); afterAll closeDatabase — như authMount.test.ts
it("trả URL Google có PKCE S256, scope, prompt", async () => {
  const res = await request(app).post("/api/v1/auth/sign-in/social").set("Origin", ORIGIN)
    .send({ provider: "google", callbackURL: `${ORIGIN}/`, errorCallbackURL: `${ORIGIN}/login` });
  expect(res.status).toBe(200);
  const url = new URL(res.body.url);
  expect(url.origin).toBe("https://accounts.google.com");
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual(["email", "openid", "profile"]);
  expect(url.searchParams.get("prompt")).toBe("select_account");
  expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:8080/api/v1/auth/callback/google");
});
it("callbackURL ngoài trustedOrigins bị từ chối", ...callbackURL "https://evil.example/" → status 403);
it("callback không có state về /login của web", async () => {
  const res = await request(app).get("/api/v1/auth/callback/google?code=x");
  expect(res.status).toBe(302);
  expect(res.headers.location).toMatch(/^http:\/\/localhost:5173\/login\?error=/);
});
it("rate limit 20/phút/IP", ...21 request cùng X-Forwarded-For → request thứ 21 là 429);
```

  `googleDisabled.test.ts` (không đặt biến): `provider: "google"` → status 404 (Better Auth `PROVIDER_NOT_FOUND`; nếu thực tế khác thì ghi đúng mã trả về và giữ assert không phải 200).
- [ ] **Step 3: Chạy, phải FAIL.**
- [ ] **Step 4: Sửa `auth.ts`:**
  - `socialProviders: env.googleEnabled ? { google: { clientId, clientSecret, prompt: "select_account" } } : {}`
  - `account: { encryptOAuthTokens: true, accountLinking: { enabled: true, requireLocalEmailVerified: true, allowDifferentEmails: false } }`
  - `user: { validateUserInfo }`
  - `onAPIError: { errorURL: \`${env.CORS_ORIGIN}/login\` }`
  - `rateLimit.customRules["/sign-in/social"] = { window: 60, max: 20 }`
  - Thêm khối Google (đã comment) vào `.env.template` và `deploy/backend.env.example`, ghi rõ để trống thì tắt Google.
- [ ] **Step 5: Chạy file mới + toàn bộ `pnpm test` backend, PASS** (test hiện có của đăng ký/đăng nhập email không đổi).
- [ ] **Step 6: Commit** — `feat(auth): AUTH-31 bật đăng nhập Google ở Better Auth`.

### Task 3: Feature `google-sign-in` (FE)

**Files:**
- Modify: `web/src/shared/config/env.ts` (thêm `VITE_GOOGLE_ENABLED: optional(z.enum(["true","false"]).default("false")).transform(v => v === "true")`), `web/src/shared/config/env.test.ts`
- Create: `web/src/features/google-sign-in/index.ts`
- Create: `web/src/features/google-sign-in/model/use-google-sign-in.ts`
- Create: `web/src/features/google-sign-in/model/errors.ts` (+ `errors.test.ts`)
- Create: `web/src/features/google-sign-in/ui/google-sign-in-button.tsx` (+ `.test.tsx`)

Ghi chú vị trí: spec ghi `shared/ui`, nhưng nút gọi `authClient` nên đặt ở `features/` như `sign-in`; vẫn dùng chung cho hai trang (quyết định khi lập plan).

**Interfaces:**
- Produces:
  - `useGoogleSignIn(): UseMutationResult<void, AuthApiError, void>` — gọi `authClient.signIn.social({ provider: "google", callbackURL: origin + "/", newUserCallbackURL: origin + "/", errorCallbackURL: origin + "/login" })`, `origin = window.location.origin`, `throwIfAuthError(error)`; client Better Auth tự chuyển trang khi có `url`.
  - `toGoogleErrorMessage(code: string): string` — bảng copy ở Global Constraints; so khớp đúng nguyên chuỗi.
  - `GoogleSignInButton(): JSX.Element | null` — trả `null` khi `env.VITE_GOOGLE_ENABLED` false. `Button variant="outline"` full width, logo Google SVG một màu (`fill="currentColor"`, có `aria-hidden`), chữ "Tiếp tục với Google" / "Đang chuyển tới Google…", lỗi mutation hiện bằng `FormAlert` dưới nút với `toAuthErrorMessage`.
  - `index.ts` xuất `GoogleSignInButton`, `toGoogleErrorMessage`.

- [ ] **Step 1: Test thất bại:**
  - `env.test.ts`: `''` → false, `'true'` → true, thiếu → false.
  - `errors.test.ts`: bốn dòng copy; `'ACCOUNT_NOT_LINKED'` và `'state_mismatch'` → thông điệp chung.
  - `google-sign-in-button.test.tsx` (mock `@/shared/api` và `@/shared/config`):
    - bấm nút gọi `signIn.social` một lần với `{ provider: 'google', callbackURL: 'http://localhost:3000/', newUserCallbackURL: 'http://localhost:3000/', errorCallbackURL: 'http://localhost:3000/login' }` (origin của jsdom; dùng `window.location.origin` trong assert).
    - hai `fireEvent.click` liên tiếp → `signIn.social` được gọi 1 lần.
    - đang chờ: nút disabled, tên "Đang chuyển tới Google…".
    - `signIn.social` trả `{ error: { status: 500 } }` → hiện alert lỗi, nút bật lại.
    - `VITE_GOOGLE_ENABLED` false → không render nút.
- [ ] **Step 2: Chạy `cd web && pnpm vitest run src/features/google-sign-in src/shared/config`, FAIL.**
- [ ] **Step 3: Viết code theo Interfaces.**
- [ ] **Step 4: PASS; `pnpm check:tokens`, `pnpm lint` sạch.**
- [ ] **Step 5: Commit** — `feat(web): AUTH-31 nút Tiếp tục với Google`.

### Task 4: Gắn vào `/login`, `/register` và báo lỗi callback (FE)

**Files:**
- Modify: `web/src/pages/login/ui/login-page.tsx`, `web/src/pages/register/ui/register-page.tsx`
- Modify: `web/src/features/sign-in/ui/sign-in-form.tsx` và `web/src/features/sign-up/...form.tsx` chỉ nếu cần slot; ưu tiên thêm prop `aboveForm?: React.ReactNode` (render sau `header`, trước form) vào cả hai form.
- Create (nếu dùng hai chỗ): `web/src/shared/ui/or-divider.tsx` — dòng "hoặc" giữa hai `Separator`.
- Test: `login-page.test.tsx`, `register-page.test.tsx`, `or-divider.test.tsx`

**Interfaces:**
- Consumes: `GoogleSignInButton`, `toGoogleErrorMessage` (Task 3); `FormAlert`.

- [ ] **Step 1: Test thất bại** (mock `@/features/google-sign-in` như cách login-page.test mock `@/features/sign-in`):
  - `/login` và `/register` có nút Google và chữ "hoặc".
  - `/login?error=account_not_linked` → `FormAlert` có đúng copy `account_not_linked`.
  - `/login?error=state_mismatch&error_description=<b>x</b>` → thông điệp chung, không có chữ "x" từ `error_description`.
  - `/login?error=access_denied&redirectTo=%2Fhistory` → sau render, URL còn `redirectTo=/history` và không còn `error` (dùng `useLocation` trong test để đọc `search`); thông báo vẫn hiện.
- [ ] **Step 2: FAIL.**
- [ ] **Step 3: Sửa trang** — `LoginPage` đọc `error` một lần vào state (`useState(() => searchParams.get('error'))`), rồi `setSearchParams` bỏ `error`/`error_description` với `{ replace: true }`; truyền `FormAlert` + `GoogleSignInButton` + `OrDivider` qua `aboveForm`. `RegisterPage` truyền `GoogleSignInButton` + `OrDivider`. Khoảng cách theo `docs/design/DESIGN.md`.
- [ ] **Step 4: PASS; chạy toàn bộ `pnpm test`, `pnpm check:tokens`, `pnpm lint`, `pnpm build` (typecheck).**
- [ ] **Step 5: Commit** — `feat(web): AUTH-31 Google ở trang đăng nhập, đăng ký`.

### Task 5: Deploy, CI và tài liệu

**Files:**
- Modify: `web/Dockerfile` (`ARG/ENV VITE_GOOGLE_ENABLED`), `.github/workflows/ci.yml` (build-arg `VITE_GOOGLE_ENABLED=${{ vars.GOOGLE_ENABLED }}`, **không** chặn build khi trống)
- Modify: `deploy/README.md` (mục Google: biến repo `GOOGLE_ENABLED`, `GOOGLE_CLIENT_ID/SECRET` trong `/srv/tox/backend.env`, bật sau AUTH-30; hai phía phải bật cùng lúc)
- Modify: `docs/architecture/auth.md` (mục 2.3 bỏ `trustedProviders`, thêm `validateUserInfo`; mục 4.3 ghi cách thực thi và lý do; bảng 2.4 thêm `VITE_GOOGLE_ENABLED`; lịch sử thay đổi)
- Modify: `docs/tasks/auth.md` (AUTH-31, 32 → `[x]` kèm dòng "Xong" và lệch nếu có; lịch sử thay đổi)
- Modify: `CLAUDE.md` (thêm `GoogleSignInButton`, `toGoogleErrorMessage`, `OrDivider` vào danh sách đã dùng chung)

- [ ] **Step 1: Sửa các file trên.**
- [ ] **Step 2: Kiểm tra** — `cd backend && pnpm test && pnpm build`; `cd web && pnpm test && pnpm build && pnpm check:tokens`; tất cả pass.
- [ ] **Step 3: Commit** — `docs(auth): AUTH-31, 32 xong; cấu hình deploy Google`.
