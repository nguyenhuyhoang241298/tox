# Phiên đăng nhập (AUTH-19) và middleware phiên (AUTH-06) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khối "Phiên đăng nhập" trong `/settings/security` (xem, đăng xuất từng thiết bị khác hoặc tất cả) và hai
middleware `requireSession` / `requireFreshSession` cho backend.

**Architecture:** Web gọi endpoint có sẵn của Better Auth (`/list-sessions`, `/revoke-session`,
`/revoke-other-sessions`) qua `authClient` trong TanStack Query. Backend đặt `freshAge: 0` để `/list-sessions` luôn
dùng được; kiểm tra fresh cho thao tác nhạy cảm do `requireFreshSession` (ngưỡng riêng 10 phút) đảm nhận.

**Tech Stack:** Better Auth 1.7.29, Express 5, Vitest + Supertest + PGlite (backend); React 19, TanStack Query 5,
shadcn/ui, Vitest + Testing Library (web).

**Spec:** `docs/superpowers/specs/2026-12-03-phien-dang-nhap-design.md`

## Global Constraints

- Better Auth giữ `1.7.29`; không thêm dependency mới (cả backend lẫn web).
- UI theo `docs/design/DESIGN.md`: chỉ token ngữ nghĩa, tái dùng `shared/ui`; `pnpm check:tokens` phải pass.
- Không copy-paste trong `web/`: logic dùng lần hai chuyển vào `shared/` và sửa luôn bản cũ.
- Mọi API call qua `useQuery`/`useMutation`; nút khóa khi đang gửi; hai `fireEvent.click` liền nhau gửi một request.
- Ngưỡng fresh của `requireFreshSession`: 600 giây mặc định; mã lỗi `SESSION_NOT_FRESH` (403). Chưa đăng nhập: 401.
- Rate limit `/revoke-session` và `/revoke-other-sessions`: `{ window: 60, max: 30 }`.
- Chữ trên giao diện (tiếng Việt, đúng nguyên văn): "Phiên đăng nhập", "Các thiết bị đang đăng nhập vào tài khoản của
  bạn.", "Thiết bị này", "Đang hoạt động", "Hoạt động <tương đối>", "Đăng xuất", "Đang đăng xuất…", "Đăng xuất khỏi
  các thiết bị khác", "Đã đăng xuất thiết bị.", "Đã đăng xuất khỏi các thiết bị khác.", "Không tải được danh sách
  phiên.", "Thử lại", "Thiết bị không xác định".
- Không đưa model ID vào commit; commit kết thúc bằng hai dòng attribution của session.

## Review Focus

1. **Phiên hiện tại không có trong danh sách** (ví dụ vừa đổi mật khẩu, `useSession` chưa cập nhật id): không được
   hiện nút "Đăng xuất" cho phiên đang dùng nhầm, cũng không vỡ trang → test trong Task 5: khi không id nào khớp, mọi
   dòng là "phiên khác", không dòng nào có nhãn "Thiết bị này".
2. **Thu hồi một phiên đã hết hạn/đã bị thu hồi ở máy khác** (Better Auth trả `{ status: true }` hoặc lỗi): danh sách
   vẫn tải lại → test Task 5: lỗi 4xx từ `revokeSession` vẫn invalidate danh sách và hiện `FormAlert`.
3. **User agent rỗng / null** (phiên tạo từ script, `userAgent: null`): hiện "Thiết bị không xác định", icon Monitor →
   test Task 4.
4. **iPad gửi UA kiểu macOS** ("Macintosh" + Safari, không có "iPad"): chấp nhận hiện "Safari trên macOS"; ghi trong
   test Task 4 để không ai "sửa" thành đoán mò theo touch.
5. **Thu hồi phiên của user khác bằng token đoán/đánh cắp**: phải không có tác dụng → test Task 2.

---

### Task 1: `requireSession` / `requireFreshSession` (AUTH-06)

**Files:**
- Create: `backend/src/common/middleware/requireSession.ts`
- Test: `backend/src/common/middleware/__tests__/requireSession.test.ts` (tạo thư mục nếu chưa có; nếu dự án để test
  middleware ở `backend/src/common/__tests__/` thì đặt ở đó cho cùng kiểu)

**Interfaces:**
- Produces:
  - `type AuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>`
  - `requireSession: RequestHandler` — gắn `res.locals.session: AuthSession`.
  - `requireFreshSession(options?: { maxAgeSeconds?: number }): RequestHandler`
  - `isSessionFresh(createdAt: Date, maxAgeSeconds: number, now?: Date): boolean` (true khi `now - createdAt < maxAgeSeconds*1000`)
  - `SESSION_NOT_FRESH = "SESSION_NOT_FRESH"`, `FRESH_SESSION_MAX_AGE_SECONDS = 600`
  - Khai báo kiểu `res.locals.session` bằng module augmentation của Express (`Locals`).

- [ ] **Step 1: Viết test (thất bại).** File test `vi.mock("@/db", ...)` như `changePassword.test.ts`, dựng app
  Express nhỏ: `app.use(clientIp)`, mount `toNodeHandler(auth)` như `server.ts` (hoặc dùng `app` của `@/server` để
  đăng nhập rồi gọi app nhỏ với cookie), route `GET /me` dùng `requireSession` trả `res.locals.session.user.id`,
  `GET /fresh` dùng `requireFreshSession()`, `GET /fresh-60` dùng `requireFreshSession({ maxAgeSeconds: 60 })`.
  Test:
  - `401 khi không có cookie` — `body.success === false`, `statusCode === 401`.
  - `401 khi cookie bị sửa chữ ký` (đổi ký tự cuối của cookie).
  - `401 khi phiên đã bị đăng xuất` (gọi `POST /api/v1/auth/sign-out` với cookie, rồi `/me`).
  - `trả đúng user khi phiên hợp lệ` — id khớp `userRow(email).id`.
  - `fresh: phiên vừa đăng nhập thì qua` (200).
  - `fresh: phiên tạo 11 phút trước thì 403 SESSION_NOT_FRESH` — `UPDATE session SET created_at = now() - 11 phút`
    qua drizzle; `body.message` bất kỳ, `body.responseObject.code === "SESSION_NOT_FRESH"`.
  - `fresh: maxAgeSeconds tùy chỉnh` — lùi 2 phút: `/fresh` 200, `/fresh-60` 403.
  - `isSessionFresh` bảng: 599s → true, 600s → false, tương lai → true.
- [ ] **Step 2:** `cd backend && pnpm vitest run src/common/middleware` → FAIL (module không tồn tại).
- [ ] **Step 3: Cài đặt.** `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`; 401 →
  `res.status(401).json(ServiceResponse.failure("Bạn cần đăng nhập", null, 401))`; 403 →
  `ServiceResponse.failure("Vì an toàn, hãy đăng nhập lại", { code: SESSION_NOT_FRESH }, 403)`. Lỗi ném ra từ
  `getSession` → `next(err)`. Chú thích tiếng Việt ở đầu file: vì sao ngưỡng riêng, không dựa `freshAge` của Better
  Auth (đặt 0 ở Task 2).
- [ ] **Step 4:** chạy lại → PASS; `pnpm check` (biome) sạch.
- [ ] **Step 5: Commit** `Auth: middleware requireSession và requireFreshSession (AUTH-06)`.

### Task 2: Cấu hình phiên của Better Auth + test endpoint phiên

**Files:**
- Modify: `backend/src/api/auth/auth.ts` (thêm `session`, 2 dòng `customRules`)
- Test: `backend/src/api/auth/__tests__/sessions.test.ts`
- Modify: `backend/src/api/auth/__tests__/helpers.ts` (thêm hằng `LIST_SESSIONS`, `REVOKE_SESSION`,
  `REVOKE_OTHER_SESSIONS` nếu test khác cũng cần; nếu không, để trong file test)

**Interfaces:**
- Consumes: không.
- Produces: `auth` có `session: { freshAge: 0 }` (chú thích: kiểm tra fresh do `requireFreshSession`/hook; hệ quả
  `/unlink-account` không còn đòi fresh, AUTH-33 phải tự chặn).

- [ ] **Step 1: Viết test.** Đăng ký + `markVerified` + đăng nhập 2 lần với `User-Agent` khác nhau (cookie A, B).
  - `liệt kê mọi phiên còn hạn` — `GET /list-sessions` với A → 2 phần tử, có `userAgent` của cả hai.
  - `vẫn liệt kê được khi phiên đã hơn 1 ngày tuổi` — lùi `created_at` của phiên A 2 ngày → 200 (khóa `freshAge: 0`).
  - `đăng xuất một phiên khác` — `POST /revoke-session` `{ token: <token của B lấy từ list> }` với A → B nhận
    `/get-session` trả `null`, A vẫn có phiên.
  - `không đăng xuất được phiên của người khác` — user thứ hai C; A gửi token của C → C vẫn có phiên.
  - `đăng xuất mọi phiên khác` — thêm phiên D; `POST /revoke-other-sessions` với A → list chỉ còn 1 (A).
  - `chưa đăng nhập thì 401` cho cả 3 endpoint.
  - `rate limit 30/phút` — 31 lần `/revoke-other-sessions` cùng IP → lần 31 là 429.
- [ ] **Step 2:** `pnpm vitest run src/api/auth/__tests__/sessions.test.ts` → test "hơn 1 ngày tuổi" và rate limit FAIL.
- [ ] **Step 3:** sửa `auth.ts` theo Interfaces và Global Constraints.
- [ ] **Step 4:** chạy file test → PASS; chạy cả `pnpm test` backend → PASS.
- [ ] **Step 5: Commit** `Auth: tắt freshAge của Better Auth, rate limit thu hồi phiên; test danh sách phiên`.

### Task 3: `useInFlightGuard` dùng chung (chặn bấm đúp)

**Files:**
- Create: `web/src/shared/lib/use-in-flight-guard.ts`, test `use-in-flight-guard.test.ts`
- Modify: `web/src/shared/lib/index.ts` (export)
- Modify: `web/src/widgets/app-shell/ui/app-shell.tsx` (thay `sending` ref bằng hook; test app-shell hiện có phải pass)

**Interfaces:**
- Produces: `useInFlightGuard(): <T>(key: string, fn: () => Promise<T>) => Promise<T> | undefined` — gọi lần hai cùng
  `key` khi lần trước chưa xong thì trả `undefined`, không gọi `fn`; key khác chạy song song; lỗi của `fn` vẫn ném ra
  và nhả key.

- [ ] **Step 1: Test** (`renderHook`): cùng key gọi 2 lần đồng bộ → `fn` chạy 1 lần; khác key → 2 lần; sau khi
  promise xong (cả reject) gọi lại được.
- [ ] **Step 2:** `cd web && pnpm vitest run src/shared/lib/use-in-flight-guard.test.ts` → FAIL.
- [ ] **Step 3:** cài đặt bằng `useRef<Set<string>>`; refactor `UserBlock` trong app-shell dùng
  `guard('sign-out', ...)`.
- [ ] **Step 4:** `pnpm vitest run src/shared/lib src/widgets/app-shell` → PASS.
- [ ] **Step 5: Commit** `Web: useInFlightGuard dùng chung chặn gửi hai lần`.

### Task 4: `describeUserAgent`

**Files:**
- Create: `web/src/features/sessions/lib/describe-user-agent.ts`, test `describe-user-agent.test.ts`

**Interfaces:**
- Produces: `type DeviceKind = 'desktop' | 'phone' | 'tablet'`;
  `describeUserAgent(ua: string | null | undefined): { label: string; kind: DeviceKind }`. `label` dạng
  `"<Trình duyệt> trên <Hệ điều hành>"`; chỉ biết một phần thì chỉ phần đó ("Chrome", "Android"); không biết gì →
  `"Thiết bị không xác định"`, `kind: 'desktop'`.

- [ ] **Step 1: Test bảng** (`test.each`) với UA thật: Chrome/Windows → "Chrome trên Windows", desktop; Edge/Windows
  → "Edge trên Windows" (không phải Chrome); Opera (`OPR/`) → "Opera…"; Firefox/Linux; Safari/macOS; Safari/iPhone →
  "Safari trên iPhone", phone; Chrome trên iOS (`CriOS`) → "Chrome trên iPhone"; Safari/iPad → "Safari trên iPad",
  tablet; iPad kiểu desktop (UA Macintosh) → "Safari trên macOS", desktop (Review Focus 4); Chrome/Android `Mobile` →
  phone; Android không `Mobile` → tablet; Samsung Internet → "Samsung Internet trên Android"; ChromeOS (`CrOS`);
  `''`, `null`, `undefined`, `'curl/8.0'` → "Thiết bị không xác định".
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** cài đặt bằng danh sách regex có thứ tự (Edge, Opera, Samsung trước Chrome; Chrome trước Safari).
- [ ] **Step 4:** chạy → PASS.
- [ ] **Step 5: Commit** `Web: đọc tên thiết bị từ user agent`.

### Task 5: Khối "Phiên đăng nhập" (AUTH-19)

**Files:**
- Modify: `web/src/entities/session/model/use-session.ts` (thêm `sessionId: string | null`; cập nhật mock ở các test
  đang mock `useSession` nếu typecheck đòi)
- Create: `web/src/features/sessions/model/use-sessions.ts`, `web/src/features/sessions/ui/sessions-card.tsx`,
  `sessions-card.test.tsx`, `web/src/features/sessions/index.ts`
- Modify: `web/src/pages/settings-security/ui/security-settings-page.tsx` (thêm `<SessionsCard />` sau
  `<ChangePasswordCard />`)

**Interfaces:**
- Consumes: `useInFlightGuard` (Task 3), `describeUserAgent` (Task 4), `useSession().sessionId`.
- Produces:
  - `SESSIONS_QUERY_KEY = ['auth', 'sessions'] as const`
  - `type SessionItem = { id: string; token: string; userAgent: string | null; ipAddress: string | null; updatedAt: Date }`
  - `useSessionsQuery(): UseQueryResult<SessionItem[], AuthApiError>`
  - `useRevokeSession(): UseMutationResult<void, AuthApiError, string /* token */>` — `mutationKey: ['auth','revoke-session']`
  - `useRevokeOtherSessions(): UseMutationResult<void, AuthApiError, void>`
  - Cả hai mutation `onSettled` → `invalidateQueries({ queryKey: SESSIONS_QUERY_KEY })`.
  - `export { SessionsCard } from './ui/sessions-card'`

- [ ] **Step 1: Test** (`sessions-card.test.tsx`, mock `@/shared/api` `authClient.{listSessions, revokeSession,
  revokeOtherSessions}` và `@/entities/session`):
  - `phiên hiện tại lên đầu, có nhãn "Thiết bị này", không có nút Đăng xuất`; dòng đó ghi "Đang hoạt động".
  - `phiên khác sắp theo updatedAt mới nhất trước`, ghi IP và "Hoạt động … trước".
  - `bấm Đăng xuất gửi đúng token, hiện "Đã đăng xuất thiết bị.", gọi lại listSessions`.
  - `hai click liền nhau trên một dòng chỉ gửi một revokeSession`; dòng khác vẫn bấm được trong lúc dòng kia đang gửi
    (nút dòng kia ghi "Đang đăng xuất…" và disabled — dùng `useMutationState` lọc `mutationKey` + `status: 'pending'`).
  - `"Đăng xuất khỏi các thiết bị khác"`: gửi một lần khi click đúp, hiện thông báo thành công; ẩn khi chỉ có một phiên.
  - `khi không phiên nào khớp sessionId, không dòng nào có nhãn "Thiết bị này"` (Review Focus 1).
  - `lỗi khi thu hồi vẫn tải lại danh sách và hiện FormAlert` (Review Focus 2); 429 → `RATE_LIMITED_MESSAGE`.
  - `đang tải hiện skeleton`; `lỗi tải hiện "Không tải được danh sách phiên." và nút "Thử lại" gọi lại listSessions`.
- [ ] **Step 2:** `pnpm vitest run src/features/sessions` → FAIL.
- [ ] **Step 3: Cài đặt** theo spec mục 5.2: `Card` + `CardHeader/Title/Description`; mỗi dòng icon `Monitor` /
  `Smartphone` / `Tablet` theo `kind`, `Badge` "Thiết bị này", `Separator` giữa các dòng, `Skeleton` 2 dòng khi tải,
  `FormAlert` cho lỗi/thành công. Thời gian tương đối bằng `Intl.RelativeTimeFormat('vi', { numeric: 'auto' })`
  (phút/giờ/ngày). Chặn bấm đúp: `guard('revoke:' + token, ...)` và `guard('revoke-others', ...)`.
- [ ] **Step 4:** `pnpm vitest run` (toàn web) → PASS; `pnpm typecheck`, `pnpm lint`, `pnpm arch`,
  `pnpm check:tokens` sạch.
- [ ] **Step 5: Commit** `Web: khối Phiên đăng nhập trong trang Bảo mật (AUTH-19)`.

### Task 6: Tài liệu

**Files:** `docs/tasks/auth.md`, `docs/architecture/auth.md`, `CLAUDE.md`, spec (trạng thái → "Đã duyệt, đã triển khai")

- [ ] **Step 1:** `docs/tasks/auth.md`: AUTH-06, AUTH-19 `[x]` kèm dòng con tóm tắt (endpoint Better Auth, `freshAge: 0`,
  ngưỡng 10 phút riêng, token trần lộ ra JS được chấp nhận); dòng AUTH-33 thêm "phải tự kiểm tra fresh
  (`isSessionFresh`) vì `freshAge: 0`"; lịch sử thay đổi.
- [ ] **Step 2:** `docs/architecture/auth.md`: mục 2.2 mô tả middleware thật và `freshAge: 0`; mục 2.3 phác thảo
  `session` sửa cho khớp; mục 9 thêm `features/sessions`; lịch sử thay đổi.
- [ ] **Step 3:** `CLAUDE.md`: thêm `useInFlightGuard` vào danh sách đã dùng chung (web); thêm một dòng backend:
  `requireSession` / `requireFreshSession` / `isSessionFresh` ở `common/middleware/requireSession.ts`.
- [ ] **Step 4: Commit** `Docs: AUTH-06, AUTH-19 xong`.
