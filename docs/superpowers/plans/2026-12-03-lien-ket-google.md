# Liên kết / hủy liên kết Google (AUTH-33) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khối "Tài khoản liên kết" trong `/settings/security` để liên kết và hủy liên kết Google, chỉ khi phiên còn fresh (10 phút), có thư báo.

**Architecture:** Dùng endpoint có sẵn của Better Auth (`/list-accounts`, `/link-social`, `/callback/google`, `/unlink-account`); siết bằng before/after hook trong `backend/src/api/auth/hooks.ts` và một database hook cho thư báo liên kết. Web thêm feature `features/linked-accounts` theo mẫu `features/sessions`, gắn vào `pages/settings-security`.

**Tech Stack:** Better Auth 1.7.29, Express, Drizzle, Vitest + supertest + PGlite (backend); React, TanStack Query, react-router, Testing Library, shadcn (web).

**Spec:** [docs/superpowers/specs/2026-12-03-lien-ket-google-design.md](../specs/2026-12-03-lien-ket-google-design.md)

## Global Constraints

- Ngưỡng fresh: `FRESH_SESSION_MAX_AGE_SECONDS` (600 s) và `isSessionFresh` có sẵn ở `backend/src/api/auth/sessionFreshness.ts`; lỗi 403 mã `SESSION_NOT_FRESH`, message "Vì an toàn, hãy đăng nhập lại".
- Hủy tài khoản `credential` → 400 mã `CANNOT_UNLINK_PASSWORD`. Cách cuối cùng do Better Auth chặn (`FAILED_TO_UNLINK_LAST_ACCOUNT`), không đặt `allowUnlinkingAll`.
- Rate limit: `/link-social` và `/unlink-account` mỗi đường `{ window: 60, max: 10 }`.
- Web theo `CLAUDE.md`: chỉ semantic token, dùng lại `shared/ui` (`Card`, `FormAlert`, `Button`, `Badge`, `Skeleton`), không copy-paste (đoạn lặp chuyển về `shared/`), mọi lệnh gọi API qua `useQuery`/`useMutation`, nút khóa khi đang gửi, có test hai `fireEvent.click` đồng bộ chỉ gửi một request. Chạy `pnpm check:tokens`.
- Không bao giờ hiện `error_description` từ URL.
- Khối ẩn hẳn khi `env.VITE_GOOGLE_ENABLED` là `false`.
- Câu chữ web (chính xác):
  - Tiêu đề "Tài khoản liên kết", mô tả "Đăng nhập TOX bằng tài khoản khác."
  - Trạng thái: "Đã liên kết" / "Chưa liên kết"; nút "Liên kết" / "Hủy liên kết"; nhãn chờ "Đang chuyển tới Google…" / "Đang hủy liên kết…".
  - Chỉ có Google: "Đây là cách đăng nhập duy nhất của bạn nên không hủy liên kết được."
  - Thành công: "Đã liên kết Google." / "Đã hủy liên kết Google."
  - Không fresh: "Vì an toàn, hãy đăng nhập lại để tiếp tục." + nút "Đăng nhập lại".
  - Lỗi tải: "Không tải được tài khoản liên kết." + nút "Thử lại".
  - Mã lỗi: `email_does_not_match` → "Email Google khác email tài khoản TOX. Hãy chọn tài khoản Google dùng cùng email."; `account_already_linked_to_different_user` → "Tài khoản Google này đã gắn với một tài khoản TOX khác."; `unable_to_link_account` → "Không liên kết được. Google cần xác nhận email của bạn đã được xác minh."; `access_denied` → "Bạn đã dừng liên kết Google."; `FAILED_TO_UNLINK_LAST_ACCOUNT` → câu "cách đăng nhập duy nhất" ở trên; mã khác khi liên kết → "Không liên kết được Google. Vui lòng thử lại."; khi hủy → "Không hủy liên kết được. Vui lòng thử lại."; 429 → `RATE_LIMITED_MESSAGE`.

## Review Focus

- Tài khoản Google liên kết rồi, phiên vẫn fresh, người dùng tải lại trang `/settings/security?linked=google`: thông báo không được hiện lại lần hai (tham số phải bị xóa khỏi URL). → test ở Task 4.
- `accountId` của user **khác** gửi lên `/unlink-account`: không xóa được gì, không lộ tài khoản đó có tồn tại (Better Auth trả `ACCOUNT_NOT_FOUND`; hook chặn `credential` chỉ xét tài khoản của chính user). → test ở Task 1.
- Người dùng có mật khẩu + Google, hủy Google, rồi danh sách phải hiện "Chưa liên kết" mà không cần tải lại trang. → test ở Task 4.
- Đăng ký mới bằng Google và tự gộp lúc đăng nhập (AUTH-32) **không** gửi thư "đã liên kết". → test ở Task 2.
- Bấm "Đăng nhập lại" phải đăng xuất trước rồi mới tới `/login?redirectTo=%2Fsettings%2Fsecurity` (nếu không, GuestOnly của `/login` đưa thẳng về `/`). → test ở Task 4.

---

## File Structure

Backend:
- Modify `backend/src/api/auth/hooks.ts`: hàm dùng chung `assertFreshSession(ctx)` cho `/link-social` và `/unlink-account`; chặn `credential`; after hook gửi thư hủy liên kết.
- Create `backend/src/api/auth/googleLinkNotice.ts`: `notifyManualGoogleLink(account)` cho database hook.
- Modify `backend/src/api/auth/auth.ts`: rate limit, `databaseHooks.account.create.after`.
- Create `backend/src/emails/GoogleLinked.tsx`, `backend/src/emails/GoogleUnlinked.tsx`; modify `backend/src/api/auth/emails.tsx`.
- Tests: create `backend/src/api/auth/__tests__/linkedAccounts.test.ts`, `backend/src/api/auth/__tests__/googleLinkNotice.test.ts`; modify `backend/src/emails/__tests__/emails.test.ts`; chuyển block "hủy liên kết tài khoản cần phiên fresh" từ `sessions.test.ts` sang `linkedAccounts.test.ts`.

Web:
- Create `web/src/shared/lib/hooks/use-one-time-search-params.ts` (+ test); refactor `web/src/pages/login/ui/login-page.tsx` dùng nó.
- Create `web/src/features/linked-accounts/{index.ts, model/use-linked-accounts.ts, model/messages.ts, model/messages.test.ts, ui/linked-accounts-card.tsx, ui/linked-accounts-card.test.tsx}`.
- Modify `web/src/pages/settings-security/ui/security-settings-page.tsx`.

Docs: `docs/architecture/auth.md` (mục 4.3), `docs/tasks/auth.md`, `CLAUDE.md` (danh sách shared).

---

### Task 1: Backend chặn `/link-social`, `/unlink-account`

**Files:**
- Modify: `backend/src/api/auth/hooks.ts` (đoạn `UNLINK_ACCOUNT_PATH`, `beforeUnlinkAccount`, `authBeforeHook`)
- Modify: `backend/src/api/auth/auth.ts` (`rateLimit.customRules`)
- Create: `backend/src/api/auth/__tests__/linkedAccounts.test.ts`
- Modify: `backend/src/api/auth/__tests__/sessions.test.ts` (xóa block unlink cuối file, đã chuyển sang file mới)

**Interfaces:**
- Produces: hằng `LINK_SOCIAL_PATH = "/link-social"`, `UNLINK_ACCOUNT_PATH = "/unlink-account"` trong `hooks.ts`; lỗi `CANNOT_UNLINK_PASSWORD`.

- [ ] **Step 1: Viết test thất bại** trong `linkedAccounts.test.ts`. Setup như `sessions.test.ts` (đặt `GOOGLE_CLIENT_ID/SECRET` bằng `vi.hoisted` như `googleSignIn.test.ts`, `vi.mock("@/db", …)`, spy `mailer.send`, `createUser`, `signInWith`, `ageSessions(email, seconds)` sao từ `sessions.test.ts`; nếu cả hai file cùng cần thì chuyển `createUser`/`signInWith`/`ageSessions` vào `__tests__/helpers.ts`). Helper `insertGoogleAccount(email): Promise<string>` chèn dòng `account` (`providerId: "google"`, `accountId: "g-" + email`) và trả `id`; `accountIdOf(email, providerId)` đọc id. Test:
  - `"/link-social: phiên tạo hơn 10 phút trước thì 403 SESSION_NOT_FRESH"`: `ageSessions(email, 11 * 60)`, POST `/api/v1/auth/link-social` body `{ provider: "google", callbackURL: ORIGIN + "/settings/security" }` → `status 403`, `body.code === "SESSION_NOT_FRESH"`.
  - `"/link-social: phiên vừa đăng nhập thì trả URL Google"` → 200, `new URL(body.url).origin === "https://accounts.google.com"`.
  - `"/link-social: chưa đăng nhập thì 401"`.
  - Hai test fresh của `/unlink-account` chuyển từ `sessions.test.ts` (giữ nguyên nội dung, body đổi thành `{ accountId: "x" }`).
  - `"/unlink-account: không hủy được mật khẩu"`: user có Google (`insertGoogleAccount`), POST `{ accountId: <id credential> }` → 400, `code === "CANNOT_UNLINK_PASSWORD"`; dòng credential vẫn còn.
  - `"/unlink-account: hủy Google khi còn mật khẩu"` → 200, không còn dòng `google`.
  - `"/unlink-account: không hủy được cách cuối cùng"`: xóa dòng credential trực tiếp trong DB, giữ Google, POST id Google → 400, `code === "FAILED_TO_UNLINK_LAST_ACCOUNT"`.
  - `"/unlink-account: accountId của user khác thì 400 ACCOUNT_NOT_FOUND, không xóa gì"`: A gửi id Google của B → 400, `code === "ACCOUNT_NOT_FOUND"`, dòng của B còn.
  - `"/unlink-account: accountId credential của user khác cũng chỉ ra ACCOUNT_NOT_FOUND"` (hook không được lộ đó là mật khẩu của người khác).
  - `"rate limit /link-social và /unlink-account: 10 lần/phút/IP"`: lần 11 → 429 (mỗi đường một IP).

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `cd backend && pnpm vitest run src/api/auth/__tests__/linkedAccounts.test.ts`
Expected: FAIL ở các test `/link-social` 403, `CANNOT_UNLINK_PASSWORD`, rate limit.

- [ ] **Step 3: Cài đặt.** Trong `hooks.ts`: đổi `beforeUnlinkAccount` thành `assertFreshSession(ctx: HookContext): Promise<Session | null>` (trả phiên để dùng tiếp, ném 403 như hiện tại); `authBeforeHook` gọi nó cho POST `LINK_SOCIAL_PATH` và POST `UNLINK_ACCOUNT_PATH`. Với `/unlink-account`, sau kiểm tra fresh: nếu `body.accountId` là chuỗi, tìm trong `ctx.context.internalAdapter.findAccounts(session.user.id)` tài khoản có `id === accountId`; nếu nó có `providerId === "credential"` → `APIError("BAD_REQUEST", { code: "CANNOT_UNLINK_PASSWORD", message: "Không hủy được mật khẩu" })`. Cập nhật comment ở đầu đoạn (cả hai đường). Trong `auth.ts` thêm `"/link-social": { window: 60, max: 10 }`, `"/unlink-account": { window: 60, max: 10 }` kèm comment một dòng; sửa comment `session.freshAge` (dòng "AUTH-33 phải tự chặn") thành mô tả hook hiện tại.

- [ ] **Step 4: Chạy test, xác nhận qua**

Run: `cd backend && pnpm vitest run src/api/auth/__tests__/linkedAccounts.test.ts src/api/auth/__tests__/sessions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Auth: /link-social cần phiên fresh, không cho hủy mật khẩu qua /unlink-account (AUTH-33)"`

### Task 2: Thư báo liên kết / hủy liên kết Google

**Files:**
- Create: `backend/src/emails/GoogleLinked.tsx`, `backend/src/emails/GoogleUnlinked.tsx`
- Modify: `backend/src/api/auth/emails.tsx`, `backend/src/emails/__tests__/emails.test.ts`
- Create: `backend/src/api/auth/googleLinkNotice.ts`, `backend/src/api/auth/__tests__/googleLinkNotice.test.ts`
- Modify: `backend/src/api/auth/hooks.ts` (after hook), `backend/src/api/auth/auth.ts` (`databaseHooks`)
- Modify: `backend/src/api/auth/__tests__/linkedAccounts.test.ts`

**Interfaces:**
- Consumes: `UNLINK_ACCOUNT_PATH`, `assertFreshSession` (Task 1).
- Produces: `googleLinkedMessage(user: MailUser): Promise<MailMessage>`, `googleUnlinkedMessage(user: MailUser): Promise<MailMessage>` (emails.tsx); `notifyManualGoogleLink(account: { providerId: string; userId: string }): Promise<void>` (googleLinkNotice.ts).

- [ ] **Step 1: Viết test thất bại.**
  - `emails.test.ts`: `"thư đã liên kết Google"`: `subject === "Tài khoản Google vừa được liên kết với TOX"`, text chứa "Chào An", chứa link `http://localhost:5173/settings/security`, html có `href="http://localhost:5173/settings/security"`. `"thư đã hủy liên kết Google"`: `subject === "Tài khoản Google vừa được hủy liên kết khỏi TOX"`, cùng các kiểm tra link.
  - `googleLinkNotice.test.ts` (mock `better-auth/api` `getOAuthState`, mock `@/common/mailer` `sendInBackground`, mock tra user): `"liên kết thủ công Google thì gửi thư"` (state `{ link: { userId, email } }`, `providerId: "google"`) → `sendInBackground` gọi một lần với thư tới email user; `"đăng ký mới / tự gộp (state không có link) thì không gửi"`; `"providerId khác google thì không gửi"`; `"getOAuthState ném lỗi (ngoài luồng OAuth) thì không gửi, không ném"`.
  - `linkedAccounts.test.ts`: `"hủy Google thành công thì gửi thư đã hủy liên kết"` (`vi.waitFor` + `mailsTo(send, email)` có subject trên); `"hủy thất bại (credential, cách cuối cùng) thì không gửi thư"`.

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `cd backend && pnpm vitest run src/emails src/api/auth/__tests__/googleLinkNotice.test.ts src/api/auth/__tests__/linkedAccounts.test.ts`
Expected: FAIL (hàm chưa có).

- [ ] **Step 3: Cài đặt.**
  - Template theo mẫu `PasswordChanged.tsx` (props `name`, `securityUrl`): đoạn 1 "Tài khoản Google … vừa được liên kết với / hủy liên kết khỏi tài khoản TOX của bạn."; đoạn 2 "Nếu là bạn, không cần làm gì thêm."; đoạn 3 "Nếu không phải bạn, hãy đổi mật khẩu và kiểm tra tại {securityUrl}." `securityUrl = ${env.CORS_ORIGIN}/settings/security`.
  - `notifyManualGoogleLink`: `providerId !== "google"` thì thôi; `getOAuthState()` bọc try/catch, không có `state.link` thì thôi; tra user theo `userId` (drizzle, như các file auth khác) rồi `sendInBackground(googleLinkedMessage(user))`.
  - `auth.ts`: `databaseHooks: { account: { create: { after: (account) => notifyManualGoogleLink(account) } } }` kèm comment: chỉ liên kết thủ công (AUTH-33), đăng ký mới/tự gộp không có `state.link`.
  - `hooks.ts`: before hook `/unlink-account` ghi nhớ `{ email, name, providerId }` của tài khoản sắp hủy vào `WeakMap` theo `ctx.context` (như `pendingChangePasswords`); `authAfterHook` với `UNLINK_ACCOUNT_PATH`: lấy và xóa khỏi map, `returned` không phải `APIError` và `providerId === "google"` thì `sendInBackground(googleUnlinkedMessage(...))`.

- [ ] **Step 4: Chạy toàn bộ test backend**

Run: `cd backend && pnpm test && pnpm check`
Expected: PASS, không lỗi lint/type.

- [ ] **Step 5: Commit** — `git commit -m "Auth: thư báo liên kết và hủy liên kết Google (AUTH-33)"`

### Task 3: Web — `useOneTimeSearchParams` dùng chung

**Files:**
- Create: `web/src/shared/lib/hooks/use-one-time-search-params.ts`, `web/src/shared/lib/hooks/use-one-time-search-params.test.tsx`
- Modify: `web/src/shared/lib/index.ts`, `web/src/pages/login/ui/login-page.tsx:19-34`

**Interfaces:**
- Produces: `useOneTimeSearchParams<K extends string>(keys: readonly K[], alsoRemove?: readonly string[]): Record<K, string | null>` — đọc giá trị lúc mount (giữ qua `useState`), rồi xóa `keys` và `alsoRemove` khỏi URL bằng `setSearchParams(..., { replace: true })`, giữ các tham số khác.

- [ ] **Step 1: Viết test thất bại** (`MemoryRouter` + hiển thị `location.search`): `"trả giá trị lúc mount rồi xóa khỏi URL, giữ tham số khác"` (`?error=x&error_description=y&redirectTo=%2Fa`, keys `['error']`, alsoRemove `['error_description']` → trả `{ error: 'x' }`, URL còn `?redirectTo=%2Fa`); `"không có tham số thì trả null, không đổi URL"`.
- [ ] **Step 2: Chạy** `cd web && pnpm vitest run src/shared/lib/hooks/use-one-time-search-params.test.tsx` → FAIL.
- [ ] **Step 3: Cài đặt** hook; `login-page.tsx` dùng `const { error: googleError } = useOneTimeSearchParams(['error'], ['error_description'])`, bỏ `useState`/`useEffect` cũ, giữ comment lý do.
- [ ] **Step 4: Chạy** `cd web && pnpm vitest run src/shared/lib src/pages/login` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Web: useOneTimeSearchParams dùng chung cho tham số đọc một lần"`

### Task 4: Web — khối "Tài khoản liên kết"

**Files:**
- Create: `web/src/features/linked-accounts/index.ts`, `model/use-linked-accounts.ts`, `model/messages.ts`, `model/messages.test.ts`, `ui/linked-accounts-card.tsx`, `ui/linked-accounts-card.test.tsx`
- Modify: `web/src/pages/settings-security/ui/security-settings-page.tsx`
- Create: `web/src/shared/ui/google-icon.tsx`; modify `web/src/shared/ui/index.ts`, `web/src/features/google-sign-in/ui/google-sign-in-button.tsx`

**Interfaces:**
- Consumes: `useOneTimeSearchParams` (Task 3); `useSession`, `useSignOut` (`@/entities/session`); `useInFlightGuard`, `throwIfAuthError`, `toAuthErrorMessage`, `RATE_LIMITED_MESSAGE` (`@/shared/lib`); `env` (`@/shared/config/env`); lỗi backend `SESSION_NOT_FRESH`, `CANNOT_UNLINK_PASSWORD`, `FAILED_TO_UNLINK_LAST_ACCOUNT` (Task 1).
- Produces: `LinkedAccountsCard` (export từ `@/features/linked-accounts`).
  - `LINKED_ACCOUNTS_QUERY_KEY = ['auth', 'accounts']`
  - `useLinkedAccountsQuery(userId: string | null): UseQueryResult<{ google: { accountId: string } | null; hasPassword: boolean }, AuthApiError>` — khóa thêm `userId`; map từ `authClient.listAccounts()` (`providerId === 'google'` lấy `id` làm `accountId`; `providerId === 'credential'` → `hasPassword`).
  - `useLinkGoogle(): UseMutationResult<void, AuthApiError, void>` — `authClient.linkSocial({ provider: 'google', callbackURL: `${origin}/settings/security?linked=google`, errorCallbackURL: `${origin}/settings/security` })` với `origin = window.location.origin`.
  - `useUnlinkGoogle(): UseMutationResult<void, AuthApiError, string>` — `authClient.unlinkAccount({ accountId })`, `onSettled` invalidate `LINKED_ACCOUNTS_QUERY_KEY`.
  - `messages.ts`: `toLinkErrorMessage(code: string): string` (mã từ URL), `toUnlinkErrorMessage(err: unknown): string`, `isSessionNotFresh(err: unknown): boolean`, các hằng câu chữ ở Global Constraints.

- [ ] **Step 1: Viết test thất bại.**
  - `messages.test.ts`: `test.each` mỗi mã ở Global Constraints → đúng câu; mã lạ / `''` / `'__proto__'` → câu chung liên kết; `toUnlinkErrorMessage({ status: 429 })` → `RATE_LIMITED_MESSAGE`; `{ code: 'FAILED_TO_UNLINK_LAST_ACCOUNT' }` → câu "cách đăng nhập duy nhất"; khác → "Không hủy liên kết được. Vui lòng thử lại."
  - `linked-accounts-card.test.tsx` (mock `@/shared/api` `listAccounts/linkSocial/unlinkAccount/signOut`, mock `@/entities/session`, mock `@/shared/config/env`, render trong `MemoryRouter` + `QueryClientProvider` như `sessions-card.test.tsx`, hiển thị `location` để kiểm tra điều hướng):
    - `"chưa liên kết: hiện Chưa liên kết và nút Liên kết"`.
    - `"đã liên kết, có mật khẩu: nút Hủy liên kết"`.
    - `"chỉ có Google: không có nút, hiện câu cách đăng nhập duy nhất"`.
    - `"bấm Liên kết hai lần đồng bộ chỉ gọi linkSocial một lần, nút hiện Đang chuyển tới Google…"`; kiểm tra tham số `callbackURL` / `errorCallbackURL`.
    - `"bấm Hủy liên kết hai lần đồng bộ chỉ gọi unlinkAccount một lần"`; sau khi xong `listAccounts` được gọi lại và hiện "Chưa liên kết" + "Đã hủy liên kết Google."
    - `"?linked=google hiện Đã liên kết Google. rồi xóa tham số"`; `"?error=email_does_not_match&error_description=x hiện câu tiếng Việt, không hiện x, xóa cả hai tham số"`.
    - `"linkSocial trả 403 SESSION_NOT_FRESH: hiện câu đăng nhập lại; bấm Đăng nhập lại gọi signOut rồi tới /login?redirectTo=%2Fsettings%2Fsecurity"` (thứ tự: `signOut` gọi trước khi location đổi).
    - `"unlinkAccount trả 403 SESSION_NOT_FRESH cũng hiện câu đăng nhập lại"`.
    - `"tải lỗi: hiện Không tải được… và nút Thử lại gọi lại listAccounts"`.
    - `"Google tắt: không render gì"`.
- [ ] **Step 2: Chạy** `cd web && pnpm vitest run src/features/linked-accounts` → FAIL.
- [ ] **Step 3: Cài đặt.** `LinkedAccountsCard` theo bố cục `SessionsCard`: một dòng có biểu tượng Google (SVG đang nội tuyến trong `features/google-sign-in/ui/google-sign-in-button.tsx`: chuyển thành `GoogleIcon` trong `web/src/shared/ui/google-icon.tsx`, export từ `@/shared/ui`, nút đăng nhập Google dùng lại; test nút Google hiện có vẫn phải qua), tên "Google", `Badge` trạng thái, nút bên phải. Chặn bấm đôi bằng `useInFlightGuard` (key `'link'` / `'unlink'`) cộng `disabled={mutation.isPending}`. Trạng thái thông báo `{ variant, text, reauth?: boolean }` hiện bằng `FormAlert`; `reauth` thêm `action` là nút "Đăng nhập lại" (khóa khi `signOut.isPending`) → `await signOut.mutateAsync()` rồi `navigate('/login?redirectTo=%2Fsettings%2Fsecurity', { replace: true })`. Đọc `linked`/`error` bằng `useOneTimeSearchParams(['linked', 'error'], ['error_description'])`. `env.VITE_GOOGLE_ENABLED` sai thì `return null`. Thêm `<LinkedAccountsCard />` sau `<SessionsCard />` và sửa comment của trang.
- [ ] **Step 4: Chạy** `cd web && pnpm test && pnpm lint && pnpm check:tokens && pnpm build` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Web: khối Tài khoản liên kết trong trang Bảo mật (AUTH-33)"`

### Task 5: Tài liệu

**Files:**
- Modify: `docs/tasks/auth.md` (AUTH-33 `[x]` + dòng "Xong (nhánh claude/amazing-dijkstra-kbjwn5)…" nêu lệch: `/link-social` cũng cần fresh, chặn hủy `credential`, thư báo, chưa test callback liên kết đầy đủ → AUTH-34; thêm dòng Lịch sử thay đổi 03/12/2026)
- Modify: `docs/architecture/auth.md` mục 4.3 (liên kết thủ công đã triển khai, các mã lỗi, hook)
- Modify: `docs/superpowers/specs/2026-12-03-lien-ket-google-design.md` (trạng thái "Đã duyệt, đã triển khai")
- Modify: `CLAUDE.md` (thêm `useOneTimeSearchParams`, `GoogleIcon` vào danh sách shared)

- [ ] **Step 1: Sửa tài liệu như trên.**
- [ ] **Step 2: Commit** — `git commit -m "Docs: AUTH-33 xong"`

Thử với Google thật (liên kết, hủy, email khác nhau) làm sau khi deploy, ghi kết quả vào `docs/tasks/auth.md`.
