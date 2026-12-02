# Đổi mật khẩu, khung sidebar và trang Cài đặt (AUTH-18) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng đang đăng nhập đổi được mật khẩu ở `/settings/security`, trong khung ứng dụng mới có sidebar shadcn.

**Architecture:** Backend dùng endpoint `/change-password` của Better Auth, siết bằng before/after hook trong
`backend/src/api/auth/hooks.ts` và một bộ đếm nhập sai theo user. Web thêm Sidebar của shadcn vào `shared/ui`, widget
`widgets/app-shell`, layout route trong `app/router.tsx`, trang `pages/settings` (layout có menu mục) và
`pages/settings-security` (danh sách khối), feature `features/change-password`.

**Tech Stack:** Better Auth 1.7.29, Express, Vitest + supertest + PGlite (backend); React 19, React Router 8, TanStack
Query, react-hook-form + zod, Tailwind 4, Radix, Vitest + Testing Library (web).

**Spec:** [docs/superpowers/specs/2026-12-02-doi-mat-khau-design.md](../specs/2026-12-02-doi-mat-khau-design.md)

## Global Constraints

- Mọi UI theo `docs/design/DESIGN.md`: chỉ semantic token, không `text-sm`/`text-xl` (dùng `text-label`, `text-body`…),
  icon `lucide-react` stroke 1.75, mục bấm được cao ≥ 44px. `pnpm check:tokens` phải pass.
- Không copy-paste trong `web/`: cần lần hai thì chuyển vào `shared/`, cập nhật danh sách "Already shared" của `CLAUDE.md`.
- Mọi API call qua `useMutation`/`useQuery`; nút khóa khi đang gửi (`busy = isSubmitting || mutation.isPending`), có
  nhãn pending, có test hai `fireEvent.click` liền nhau chỉ gửi một request.
- Giới hạn nhập sai mật khẩu hiện tại: **5 lần trong 15 phút theo userId**, 429 `CHANGE_PASSWORD_THROTTLED` có
  `retryAfter` (giây) và header `Retry-After`. Rate limit IP `/change-password`: `{ window: 900, max: 10 }`.
- `revokeOtherSessions` luôn là `true` phía server, bất kể client gửi gì.
- Điểm chia mobile 768px. Mỗi trang chỉ một `<main>`.
- Copy cố định (tiếng Việt, đúng từng chữ): xem các bước có trích dẫn trong ngoặc kép.
- Comment trong code viết tiếng Việt như code hiện có; tên test web tiếng Anh, test backend tiếng Việt (theo file cùng thư mục).
- Lệnh: backend `cd backend && pnpm test`, `pnpm lint` (biome), `pnpm typecheck` nếu có; web `cd web && pnpm test`,
  `pnpm lint`, `pnpm typecheck`, `pnpm arch`, `pnpm check:tokens`. Đọc `package.json` của từng phần để dùng đúng tên script.
- Commit message tiếng Việt theo mẫu `Auth: …`, `Web: …`, `Docs: …`, kết thúc bằng hai dòng attribution của phiên.

## Review Focus

1. **Gửi song song nhiều request sai mật khẩu hiện tại** → không được lọt quá 5 lần đoán: lần đang chạy tính như đã sai
   (Task 1, test "lần đang chạy được tính").
2. **Client gửi `revokeOtherSessions: false` hoặc bỏ trường** → phiên khác vẫn bị thu hồi (Task 2).
3. **Phiên hết hạn khi đang ở form** (server trả 401) → không kẹt ở form với câu lỗi mơ hồ; làm mới session để
   `RequireAuth` đưa về `/login?redirectTo=…` (Task 5, test 401).
4. **Người chưa đăng nhập mở thẳng `/settings/security`** → không thấy khung/khối cài đặt, về login kèm `redirectTo`
   (Task 6).
5. **Mobile: bấm mục menu trong ngăn kéo** → ngăn kéo đóng, không che trang vừa mở (Task 4, test `setOpenMobile(false)`).

---

### Task 1: Bộ đếm nhập sai mật khẩu hiện tại theo user (BE)

**Files:**
- Create: `backend/src/api/auth/changePasswordThrottle.ts`
- Test: `backend/src/api/auth/__tests__/changePasswordThrottle.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ChangePasswordOutcome = "failure" | "success" | "aborted";
  export type ChangePasswordBegin = { blocked: false } | { blocked: true; retryAfter: number };
  export interface ChangePasswordThrottle {
    begin(userId: string): ChangePasswordBegin;          // kiểm tra + giữ chỗ; bị chặn thì không giữ chỗ
    end(userId: string, outcome: ChangePasswordOutcome): void; // kết thúc lần đã giữ chỗ
    clear(userId: string): void;
  }
  export function createChangePasswordThrottle(opts?: { now?: () => number; inFlightTtlMs?: number; maxEntries?: number }): ChangePasswordThrottle;
  export const changePasswordThrottle: ChangePasswordThrottle;
  ```

Quy tắc: lưu mốc thời gian các lần sai trong cửa sổ trượt 15 phút (`WINDOW_MS = 15 * 60_000`, `MAX_FAILURES = 5`).
`begin` bỏ mốc sai quá 15 phút và mốc in-flight quá `inFlightTtlMs` (mặc định 30_000), rồi nếu
`failures.length + inFlight.length >= 5` thì trả `{ blocked: true, retryAfter }` với
`retryAfter = max(1, ceil((failures[0] + WINDOW_MS - now) / 1000))` (nếu chỉ có in-flight mà chưa có lần sai nào thì
`retryAfter = ceil(inFlightTtlMs / 1000)`); ngược lại đẩy mốc in-flight và trả `{ blocked: false }`. `end` bỏ một mốc
in-flight cũ nhất; `failure` thêm mốc sai, `success` xóa entry, `aborted` không thêm. Xóa entry rỗng; giới hạn số entry
`maxEntries` (mặc định 100_000) bằng cách bỏ entry cũ nhất, theo cách `signInThrottle.ts` làm. Đọc `now()` lúc gọi
(mặc định `() => Date.now()`) để test giả được đồng hồ.

- [ ] **Step 1: Viết test thất bại** (đồng hồ giả qua `now`):
  - `"5 lần sai thì lần thứ 6 bị chặn với retryAfter 900"`: 5 × (`begin` → `end("failure")`) ở t=0; `begin` →
    `{ blocked: true, retryAfter: 900 }`.
  - `"hết 15 phút kể từ lần sai đầu thì thử lại được"`: như trên, tiến 15 phút + 1 ms → `{ blocked: false }`.
  - `"lần đang chạy được tính"`: 5 × `begin` không `end` → lần `begin` thứ 6 bị chặn.
  - `"aborted trả lại lượt"`: 5 × (`begin` → `end("aborted")`) → `begin` không bị chặn.
  - `"success xóa bộ đếm"`: 4 lần sai, rồi `begin` → `end("success")`, rồi 4 lần sai nữa → `begin` không bị chặn.
  - `"user khác không bị ảnh hưởng"`: user A bị chặn, user B `begin` → `{ blocked: false }`.
  - `"clear mở khóa ngay"`.
- [ ] **Step 2:** `cd backend && pnpm vitest run src/api/auth/__tests__/changePasswordThrottle.test.ts` → FAIL (module chưa có).
- [ ] **Step 3:** Viết `changePasswordThrottle.ts` theo Interfaces và quy tắc trên.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `Auth: bộ đếm nhập sai mật khẩu hiện tại theo user`.

### Task 2: Siết `/change-password` bằng hook (BE)

**Files:**
- Modify: `backend/src/api/auth/hooks.ts` (thêm nhánh `/change-password` vào `authBeforeHook`/`authAfterHook`)
- Modify: `backend/src/api/auth/auth.ts` (`rateLimit.customRules`)
- Modify: `backend/src/api/auth/__tests__/helpers.ts` (thêm hằng và helper)
- Test: `backend/src/api/auth/__tests__/changePassword.test.ts`

**Interfaces:**
- Consumes: `changePasswordThrottle` (Task 1); `assertPasswordAllowed(password, email)` (`password.ts`);
  `passwordChangedMessage(user)` (`emails.tsx`); `signInThrottle.clear(email)`; `sendInBackground`;
  `getSessionFromCtx` từ `better-auth/api`.
- Produces (helpers.ts):
  ```ts
  export const CHANGE_PASSWORD = "/api/v1/auth/change-password";
  export async function changePassword(ip: string, cookie: string | null, body: Record<string, unknown>): Promise<request.Response>;
  ```
  (gửi `Origin: ORIGIN`, `X-Forwarded-For: ip`, `Cookie` nếu có; không CAPTCHA.)

Before hook (`beforeChangePassword`, `POST` + path `/change-password`):
1. `const session = await getSessionFromCtx(ctx)`; không có → `return` (endpoint trả 401).
2. `changePasswordThrottle.begin(session.user.id)`; bị chặn → log `warn({ userId, retryAfter })`, ném
   `APIError("TOO_MANY_REQUESTS", { code: "CHANGE_PASSWORD_THROTTLED", message: "Too many wrong current password attempts", retryAfter }, { "Retry-After": String(retryAfter) })`.
   Không bị chặn → ghi `pendingChangePasswords.set(ctx.context, { userId, email, name })` (WeakMap theo `ctx.context`,
   như `pendingSignIns`).
3. `newPassword` là chuỗi dài 12–128 → `await assertPasswordAllowed(newPassword, session.user.email)`. Nếu ném lỗi: gọi
   `changePasswordThrottle.end(userId, "aborted")`, xóa pending, rồi ném lại.
4. Trả `{ context: { body: { ...ctx.body, revokeOtherSessions: true } } }` (Better Auth gộp `context` trả về vào
   context của endpoint, xem `runBeforeHooks` trong `better-auth/dist/api/dispatch.mjs`).

After hook (`afterChangePassword`): lấy và xóa pending; không có → return. `returned` là APIError có
`body.code === "INVALID_PASSWORD"` → `end("failure")`; APIError khác → `end("aborted")`; thành công →
`end("success")`, `signInThrottle.clear(email)`, `sendInBackground(passwordChangedMessage({ email, name }))`.
Đọc kiểu tham số của `passwordChangedMessage` (`MailUser`) và truyền đúng.

`auth.ts`: thêm `"/change-password": { window: 900, max: 10 }` vào `customRules`, comment: thay 3/10 giây mặc định;
chặn theo user ở hooks.ts.

- [ ] **Step 1: Viết test thất bại** `changePassword.test.ts` (khung như `resetPassword.test.ts`: `vi.mock("@/db", …)`,
  `warmUpServer`, spy `mailer.send`, đóng DB ở `afterAll`; mỗi test IP và email riêng; tạo user bằng `signUp` +
  `markVerified`, lấy cookie bằng `sessionCookie(await signIn(...))`):
  - `"đổi thành công: mật khẩu mới dùng được, mật khẩu cũ không, có thư báo"`: 200; `signIn` mật khẩu mới 200, cũ 401;
    `mailsTo(send, email)` có thư subject `"Mật khẩu TOX của bạn vừa được thay đổi"` (dùng `vi.waitFor`).
  - `"thu hồi phiên khác, phiên hiện tại vẫn dùng được"`: đăng nhập hai lần (cookie A, B); đổi bằng A; response có
    `set-cookie` phiên mới; `GET /api/v1/auth/get-session` với cookie mới trả user, với B trả `null` body.
  - `"gửi revokeOtherSessions false vẫn thu hồi phiên khác"`.
  - `"mật khẩu hiện tại sai: 400 INVALID_PASSWORD, không gửi thư"`.
  - `"mật khẩu mới vi phạm chính sách thì 400 đúng mã và mật khẩu không đổi"`: dùng một mật khẩu có `"tox"` (mã
    `PASSWORD_CONTAINS_BLOCKED_WORD`) và mật khẩu trùng email (`PASSWORD_MATCHES_EMAIL`); `credentialHash(email)` không đổi.
  - `"sai 5 lần thì lần thứ 6 bị 429 kể cả đúng mật khẩu"`: body `code: "CHANGE_PASSWORD_THROTTLED"`, `retryAfter` là số
    > 0, header `retry-after`; user khác cùng IP khác vẫn đổi được (dùng IP khác để tránh rate limit IP).
  - `"vi phạm chính sách không tính là sai"`: 6 lần mật khẩu mới bị cấm với mật khẩu hiện tại đúng → lần 7 hợp lệ 200.
  - `"không có phiên thì 401"`.
  - Gọi `changePasswordThrottle.clear` không cần: mỗi test dùng user riêng.
- [ ] **Step 2:** `pnpm vitest run src/api/auth/__tests__/changePassword.test.ts` → các test siết thêm FAIL (đổi thành
  công có thể đã pass nhờ Better Auth, trừ thư).
- [ ] **Step 3:** Cài đặt hook, rate limit, helper theo trên.
- [ ] **Step 4:** Chạy file test → PASS; rồi `pnpm test` toàn backend → PASS; lint.
- [ ] **Step 5:** Commit `Auth: siết đổi mật khẩu (chính sách, luôn thu hồi phiên khác, giới hạn nhập sai, thư báo)`.

### Task 3: Sidebar shadcn và token (Web)

**Files:**
- Create: `web/src/shared/ui/sidebar.tsx`, `sheet.tsx`, `tooltip.tsx`, `separator.tsx`, `skeleton.tsx`
- Create (do CLI): `web/src/shared/lib/hooks/use-mobile.ts`
- Modify: `web/src/shared/ui/index.ts`, `web/src/shared/lib/index.ts`, `web/src/app/styles/index.css`,
  `web/src/shared/config/test-setup.ts`, `web/package.json`
- Test: `web/src/shared/ui/sidebar.test.tsx`

**Interfaces:**
- Produces (export từ `@/shared/ui`): `Sidebar`, `SidebarProvider`, `SidebarInset`, `SidebarTrigger`, `SidebarHeader`,
  `SidebarContent`, `SidebarFooter`, `SidebarGroup`, `SidebarGroupLabel`, `SidebarGroupContent`, `SidebarMenu`,
  `SidebarMenuItem`, `SidebarMenuButton`, `SidebarSeparator`, `SidebarRail`, `useSidebar`, `Sheet*`, `Tooltip*`,
  `Separator`, `Skeleton` (đúng tên như shadcn). `useIsMobile(): boolean` từ `@/shared/lib`.

Cách lấy mã: CLI shadcn (ui.shadcn.com đã được mở trong network của môi trường):
`cd web && pnpm dlx shadcn@latest add sidebar`. CLI đọc `components.json` nên file vào `src/shared/ui`, hook vào
`src/shared/lib/hooks/use-mobile.ts` (alias `hooks`; giữ đường dẫn này, export từ `@/shared/lib`). **Không ghi đè**
`button.tsx`, `input.tsx` của dự án: trả lời "no" khi CLI hỏi (không dùng `--overwrite`); nếu CLI vẫn sửa chúng thì
`git checkout -- src/shared/ui/button.tsx src/shared/ui/input.tsx`. CLI thêm gói `radix-ui` (gói gộp): giữ, pin phiên
bản như các gói khác trong `package.json`. CLI chèn biến `--sidebar-*` bằng `oklch(...)` vào `index.css` (cả `:root`,
`.dark` và `@theme inline`): xóa các giá trị đó, thay bằng phần map token bên dưới. Sau đó xem `git diff` toàn bộ để
không còn thay đổi ngoài ý muốn.
Chỉnh sau khi CLI tạo file:
- Import trong `shared/ui` để tương đối hoặc `@/shared/...` theo kiểu các file có sẵn; kiểm tra `pnpm arch` không báo
  import sai tầng.
- `Button` của dự án không có `size="icon-sm"` hay variant shadcn khác: `SidebarTrigger` dùng `variant="ghost"`
  `size="icon"` (44×44). `Input` của sidebar (`SidebarInput`) bỏ đi nếu không dùng.
- Thay `text-sm`/`text-xs` bằng `text-label`/`text-caption`; `SidebarMenuButton` size default `min-h-11` (44px);
  `data-[active=true]` dùng `bg-sidebar-accent text-primary font-semibold` (chữ đậm để không chỉ dựa vào màu).
  `SidebarInset` render `<div>` thay vì `<main>` (trang tự có `<main>`).
- Màu chỉ dùng class `sidebar-*`, `background`, `border`, `ring`, `primary`… có sẵn; bỏ mọi `shadow-*` khác
  `shadow-card`/`shadow-popover`. Overlay của Sheet: `bg-foreground/40` (không `bg-black/50`).
- Đổi tiếng Anh hiển thị: `sr-only` "Toggle Sidebar" → "Mở/đóng thanh bên"; Sheet title "Sidebar" → "Menu",
  description → "Menu điều hướng của TOX"; nút đóng sheet "Close" → "Đóng".

`index.css`: trong `:root` thêm
`--sidebar: var(--card); --sidebar-foreground: var(--foreground); --sidebar-primary: var(--primary);
--sidebar-primary-foreground: var(--primary-foreground); --sidebar-accent: var(--muted);
--sidebar-accent-foreground: var(--foreground); --sidebar-border: var(--border); --sidebar-ring: var(--ring);`
(không cần lặp ở khối dark vì `var()` tự theo); trong `@theme inline` thêm `--color-sidebar…` tương ứng 8 biến.

`test-setup.ts`: thêm stub `window.matchMedia` (trả `matches: false`, `addEventListener`/`removeEventListener` rỗng) nếu
jsdom chưa có, để `useIsMobile` chạy được.

- [ ] **Step 1: Viết test thất bại** `sidebar.test.tsx`:
  - `"SidebarTrigger toggles the sidebar state"`: render `SidebarProvider` > `Sidebar` + `SidebarTrigger`; phần tử có
    `data-state` đổi từ `expanded` sang `collapsed` sau click nút tên "Mở/đóng thanh bên".
  - `"active menu button exposes data-active"`: `SidebarMenuButton isActive` có `data-active="true"`.
- [ ] **Step 2:** `cd web && pnpm vitest run src/shared/ui/sidebar.test.tsx` → FAIL.
- [ ] **Step 3:** Thêm gói, chép và chỉnh component, token, stub matchMedia, export.
- [ ] **Step 4:** Test file → PASS; `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm check:tokens` → PASS.
- [ ] **Step 5:** Commit `Web: thêm Sidebar của shadcn, map token sidebar vào token có sẵn`.

### Task 4: Khung ứng dụng AppShell và layout route (Web)

**Files:**
- Create: `web/src/widgets/app-shell/index.ts`, `web/src/widgets/app-shell/ui/app-shell.tsx`,
  `web/src/widgets/app-shell/config/nav.ts`
- Create: `web/src/app/app-layout.tsx`
- Modify: `web/src/app/router.tsx`, `web/src/app/root-page.tsx`, `web/src/shared/config/routes.ts`,
  `web/src/pages/home/ui/home-page.tsx`, `web/src/pages/home/ui/home-page.test.tsx`
- Test: `web/src/widgets/app-shell/ui/app-shell.test.tsx`, `web/src/app/app-layout.test.tsx`

**Interfaces:**
- Consumes: Sidebar components, `useIsMobile` (Task 3); `useSession`, `useSignOut` (`@/entities/session`); `Logo`.
- Produces:
  ```ts
  // shared/config/routes.ts
  ROUTES.settings = '/settings'; ROUTES.settingsSecurity = '/settings/security'
  // widgets/app-shell
  export function AppShell({ children }: { children: ReactNode }): JSX.Element
  // config/nav.ts
  export const MAIN_NAV: { to: AppRoute; label: string; icon: LucideIcon }[]
  // app/app-layout.tsx
  export function AppLayout(): JSX.Element | null   // session đang tải → null; có user → <AppShell><Outlet/></AppShell>; không → <Outlet/>
  ```

`MAIN_NAV` (đúng thứ tự, icon lucide): Trang chủ `/` (`House`), Kho đề `/tests` (`Library`), Luyện theo Part
`/practice` (`PencilLine`), Mini test `/mini-test` (`Timer`), Lịch sử làm bài `/history` (`History`). Nhóm có nhãn
"Học tập". Footer: mục Cài đặt `/settings` (`Settings`), rồi tên + email người dùng (email `text-caption
text-muted-foreground`, cắt bớt khi dài) và nút "Đăng xuất" (`LogOut`), pending "Đang đăng xuất…",
`disabled={signOut.isPending}`; sau khi đăng xuất gọi `refetch()` như trang chủ đang làm.

Mục đang chọn: `/` chỉ khớp chính xác; mục khác khớp tiền tố (`/settings` sáng khi ở `/settings/security`). Dùng
`NavLink`/`useLocation`; `SidebarMenuButton asChild isActive` bọc `Link`, có `aria-current="page"` khi đang chọn,
`tooltip={label}` để hiện nhãn khi thu gọn. Bấm một mục: nếu `isMobile` thì `setOpenMobile(false)`.

`AppShell`: `SidebarProvider` > `Sidebar collapsible="icon"` (header: `Link` về `/` bọc `Logo` — `variant="full"` khi
mở, `variant="mark"` khi `state === 'collapsed'`) + `SidebarRail` + `SidebarInset` (thanh trên cùng cao 56px, viền dưới
`border-border`, có `SidebarTrigger`; trên mobile thêm `Logo variant="mark"`; rồi `children`).

Router: bọc các route `/` và mọi route `COMING_SOON` trong một layout route `{ element: <AppLayout />, children: [...] }`.
Route `/settings/*` thêm ở Task 6. `RootPage` giữ nguyên logic (home khi có user, landing khi không) — khung đến từ
`AppLayout`. Trang chủ: chỉ bỏ nút "Đăng xuất" và import `useSignOut`; giữ nguyên `<main>` và bố cục.
Cập nhật `home-page.test.tsx` (không còn mock `useSignOut` nếu không cần).

- [ ] **Step 1: Viết test thất bại**
  - `app-shell.test.tsx` (mock `@/entities/session`, `MemoryRouter initialEntries={['/settings/security']}`):
    - `"shows the user's name and email"`.
    - `"marks the current section with aria-current"`: link "Cài đặt" có `aria-current="page"`, link "Trang chủ" không.
    - `"home is only active on /"`: ở `/tests`, "Trang chủ" không có `aria-current`, "Kho đề" có.
    - `"two quick clicks on Đăng xuất sign out once"`: `mutateAsync` mock; hai `fireEvent.click` → gọi 1 lần (mock
      `isPending` chuyển `true` sau lần đầu bằng cách render lại, hoặc dùng `useSignOut` thật với `authClient.signOut`
      mock + `QueryClientProvider` như test form — chọn cách thứ hai).
    - `"closes the mobile drawer after choosing an item"`: mock `useIsMobile` trả `true`, mở bằng trigger, bấm "Kho đề"
      → dialog "Menu" không còn trong tài liệu.
  - `app-layout.test.tsx`: `"renders the shell for signed-in users"` (có nút "Mở/đóng thanh bên"), `"renders the page
    alone for visitors"` (không có nút đó, vẫn có nội dung `Outlet`), `"renders nothing while the session is loading"`.
- [ ] **Step 2:** Chạy hai file → FAIL.
- [ ] **Step 3:** Cài đặt như trên.
- [ ] **Step 4:** Hai file PASS; `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm arch`, `pnpm check:tokens` → PASS.
  `pnpm arch` báo `insignificant-slice` cho `widgets/app-shell` thì thêm vào danh sách tắt trong `steiger.config.ts`
  kèm comment.
- [ ] **Step 5:** Commit `Web: khung ứng dụng có sidebar cho trang sau đăng nhập`.

### Task 5: Form đổi mật khẩu (Web)

**Files:**
- Create: `web/src/features/change-password/index.ts`, `model/schema.ts`, `model/errors.ts`,
  `model/use-change-password.ts`, `ui/change-password-card.tsx`
- Modify: `web/src/shared/ui/form-alert.tsx` (thêm biến thể thành công), `web/src/shared/ui/form-alert.test.tsx`
- Test: `web/src/features/change-password/model/errors.test.ts`, `model/schema.test.ts`,
  `ui/change-password-card.test.tsx`

**Interfaces:**
- Consumes: `newPasswordSchema`, `PASSWORD_ERROR_MESSAGES`, `RATE_LIMITED_MESSAGE`, `isRateLimited`,
  `throwIfAuthError`, `AuthApiError` (`@/shared/lib`); `PasswordInput`, `NewPasswordField`, `FormField`, `FormAlert`,
  `Card*`, `Button` (`@/shared/ui`); `useSession` (`@/entities/session`); `authClient.changePassword`.
- Produces:
  ```ts
  // shared/ui/form-alert.tsx
  FormAlert({ children, action, variant = 'error' }: { children: string; action?: ReactNode; variant?: 'error' | 'success' })
  // success: role="status", bg-success-soft text-success, icon CircleCheck; error: như hiện tại (role="alert")
  // features/change-password
  export const changePasswordSchema  // { currentPassword: string min 1 "Nhập mật khẩu hiện tại", newPassword: newPasswordSchema } + refine khác nhau
  export type ChangePasswordValues
  export type ChangePasswordError =
    | { kind: 'current'; message: string } | { kind: 'new'; message: string }
    | { kind: 'form'; message: string; forgotLink?: boolean } | { kind: 'session' }
  export function toChangePasswordError(err: unknown): ChangePasswordError
  export function useChangePassword(): UseMutationResult<void, AuthApiError, { currentPassword: string; newPassword: string }>
  export function ChangePasswordCard(): JSX.Element
  ```

`toChangePasswordError`:
- `INVALID_PASSWORD` → `current`, "Mật khẩu hiện tại không đúng."
- mã có trong `PASSWORD_ERROR_MESSAGES` (dùng `Object.hasOwn` như `reset-password/model/errors.ts`) → `new`.
- `CHANGE_PASSWORD_THROTTLED` → `form`, "Bạn nhập sai nhiều lần. Vui lòng thử lại sau N phút." với
  `N = max(1, ceil(retryAfter / 60))` (không có `retryAfter` → "Vui lòng thử lại sau." bỏ phần số), `forgotLink: true`.
- 429 khác → `form`, `RATE_LIMITED_MESSAGE`.
- `status === 401` → `session`.
- còn lại → `form`, "Không đổi được mật khẩu. Vui lòng thử lại."

Schema refine: `newPassword !== currentPassword`, lỗi ở `newPassword`: "Mật khẩu mới phải khác mật khẩu hiện tại."

`useChangePassword`: `authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })` +
`throwIfAuthError`.

`ChangePasswordCard`: `Card` > `CardHeader` (`CardTitle` "Đổi mật khẩu", `CardDescription` "Sau khi đổi, các thiết bị
khác sẽ bị đăng xuất.") > `CardContent` > form `noValidate`:
- `<input type="email" autoComplete="username" value={user.email} readOnly hidden />` (ẩn).
- `FormField`/`PasswordInput` "Mật khẩu hiện tại", `autoComplete="current-password"`.
- `NewPasswordField` "Mật khẩu mới" (đã có `autocomplete="new-password"` — kiểm tra; nếu chưa thì truyền).
- Nút submit "Đổi mật khẩu", pending "Đang đổi mật khẩu…", `disabled={busy}`, `self-start`.
- Lỗi theo `kind`: `current`/`new` → `setError` vào ô và focus; `form` → `FormAlert` (với `forgotLink` thì
  `action` là `Link` "Quên mật khẩu?" tới `ROUTES.forgotPassword`); `session` → `refetch()` của `useSession`.
- Thành công: `reset()` form, hiện `FormAlert variant="success"` "Đã đổi mật khẩu. Các thiết bị khác đã được đăng
  xuất.", `refetch().catch(() => {})`. Ẩn thông báo thành công khi người dùng gõ lại (theo dõi bằng `useWatch` hoặc
  `onChange` của form).

- [ ] **Step 1: Viết test thất bại**
  - `form-alert.test.tsx`: `"success variant is a status message"` (role `status`, có chữ).
  - `errors.test.ts`: mỗi nhánh ở trên, gồm `retryAfter: 61` → "…sau 2 phút.", `retryAfter: 30` → "…sau 1 phút.",
    mã `toString` không thành lỗi `new`.
  - `schema.test.ts`: trùng mật khẩu bị từ chối với đúng câu; thiếu mật khẩu hiện tại → "Nhập mật khẩu hiện tại".
  - `change-password-card.test.tsx` (mock `@/shared/api` `authClient.changePassword`, mock `@/entities/session` trả user
    có email, `QueryClientProvider` + `MemoryRouter` như `reset-password-form.test.tsx`):
    - `"sends both passwords and always asks to revoke other sessions"` → gọi với
      `{ currentPassword, newPassword, revokeOtherSessions: true }`.
    - `"two quick clicks send one request"` (hai `fireEvent.click` sau khi điền, promise treo).
    - `"shows the pending label while saving"`.
    - `"INVALID_PASSWORD marks the current password field"` → ô "Mật khẩu hiện tại" `aria-invalid="true"` + câu lỗi.
    - `"PASSWORD_TOO_COMMON marks the new password field"`.
    - `"CHANGE_PASSWORD_THROTTLED shows the wait time and a forgot password link"` → link "Quên mật khẩu?" tới
      `/forgot-password`.
    - `"401 refreshes the session"` → `refetch` được gọi.
    - `"success clears the form and announces it"` → hai ô rỗng, có `status` với câu thành công, `refetch` được gọi.
    - `"same new and current password does not call the API"`.
    - `"has a hidden username field for password managers"` → `input[autocomplete="username"]` có value email.
- [ ] **Step 2:** Chạy các file → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** PASS; `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm arch`, `pnpm check:tokens`. `pnpm arch` báo
  `insignificant-slice` cho `features/change-password` thì thêm vào danh sách trong `steiger.config.ts` (cùng lý do các
  feature auth khác).
- [ ] **Step 5:** Commit `Web: form đổi mật khẩu; FormAlert có biến thể thành công`.

### Task 6: Khu Cài đặt và trang Bảo mật (Web)

**Files:**
- Create: `web/src/pages/settings/index.ts`, `ui/settings-layout.tsx`, `config/sections.ts`
- Create: `web/src/pages/settings-security/index.ts`, `ui/security-settings-page.tsx`
- Modify: `web/src/app/router.tsx`
- Test: `web/src/pages/settings/ui/settings-layout.test.tsx`, `web/src/app/settings-routes.test.tsx`

**Interfaces:**
- Consumes: `ROUTES.settings`, `ROUTES.settingsSecurity`, `AppLayout` (Task 4), `ChangePasswordCard` (Task 5),
  `RequireAuth`.
- Produces:
  ```ts
  // pages/settings/config/sections.ts
  export interface SettingsSection { path: string /* đoạn con, ví dụ 'security' */; title: string; description: string; icon: LucideIcon }
  export const SETTINGS_SECTIONS: readonly SettingsSection[]  // [{ path: 'security', title: 'Bảo mật', description: 'Mật khẩu và cách đăng nhập.', icon: ShieldCheck }]
  // pages/settings
  export { SettingsLayout, SETTINGS_SECTIONS, type SettingsSection }
  // pages/settings-security
  export { SecuritySettingsPage }
  ```

Router (trong layout route của `AppLayout`):

```
{ path: ROUTES.settings, element: <RequireAuth><SettingsLayout /></RequireAuth>, children: [
  { index: true, element: <Navigate to={SETTINGS_SECTIONS[0].path} replace /> },
  { path: 'security', element: <SecuritySettingsPage /> },
]}
```

Comment ở router: thêm mục mới = thêm vào `SETTINGS_SECTIONS` + một route con ở đây.

`SettingsLayout`: `<main>` rộng tối đa `max-w-5xl`, padding trang 16/24; `h1` `text-h1` "Cài đặt"; `nav`
`aria-label="Mục cài đặt"` liệt kê `SETTINGS_SECTIONS` bằng `NavLink` (icon + title, min-h 44px, mục đang mở có
`aria-current="page"` (NavLink tự đặt), nền `muted`, chữ `primary`, chữ đậm). Desktop (`md:`) lưới 2 cột: nav rộng
`md:w-56` bên trái, nội dung `max-w-[720px]`; mobile nav là dãy ngang `overflow-x-auto` ở trên. Nội dung: `<Outlet />`.

`SecuritySettingsPage`: `<section aria-labelledby>` với `h2` `text-h2` "Bảo mật", `p` `text-muted-foreground` "Mật
khẩu và cách đăng nhập.", rồi `div` `flex flex-col gap-6` chứa các khối; hiện có `<ChangePasswordCard />`. Comment:
khối mới (phiên đăng nhập, Google, passkey) thêm vào danh sách này.

- [ ] **Step 1: Viết test thất bại**
  - `settings-layout.test.tsx`: `"lists every section with the current one marked"` (render tại `/settings/security`
    với route con giả) → link "Bảo mật" `href="/settings/security"`, `aria-current="page"`, heading "Cài đặt".
  - `settings-routes.test.tsx` (dùng `createMemoryRouter` với đúng mảng route của app — tách mảng `routes` trong
    `router.tsx` thành `export const routes` để test dùng lại; mock `@/entities/session`, mock `@/shared/api`):
    - `"/settings redirects to the security section"` → heading "Bảo mật" hiện, `router.state.location.pathname` là
      `/settings/security`.
    - `"visitors are sent to login with redirectTo"` → pathname `/login`, search `?redirectTo=%2Fsettings%2Fsecurity`,
      không có chữ "Đổi mật khẩu".
    - `"signed-in users see the change password block inside the app shell"` → có "Đổi mật khẩu" và nút
      "Mở/đóng thanh bên".
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** PASS; toàn bộ kiểm tra web như Task 4. `pnpm build` → PASS.
- [ ] **Step 5:** Commit `Web: trang Cài đặt có mục Bảo mật và khối đổi mật khẩu`.

### Task 7: Tài liệu và kiểm tra tay

**Files:**
- Modify: `docs/tasks/auth.md`, `docs/architecture/auth.md`, `docs/design/DESIGN.md`, `CLAUDE.md`

- [ ] **Step 1:** `docs/tasks/auth.md`: AUTH-18 `[x]` kèm dòng tóm tắt (endpoint Better Auth + hook; giới hạn 5 lần/15
  phút theo user, bộ đếm trong bộ nhớ; không dùng fresh session; khung sidebar và `/settings/security`); dòng lịch sử
  ngày 02/12/2026.
- [ ] **Step 2:** `docs/architecture/auth.md`: mục 7 (đổi mật khẩu: hành vi thật), mục 3.3 (ngưỡng nhập sai mật khẩu
  hiện tại), mục 9 (thay `pages/security-settings` bằng `pages/settings`, `pages/settings-security`,
  `features/change-password`, `widgets/app-shell`).
- [ ] **Step 3:** `docs/design/DESIGN.md`: quy tắc 13 → "sidebar (shadcn) ở mọi kích thước; desktop thu gọn được về
  icon; mobile (< 768px) mở dạng ngăn kéo từ nút ☰ trên thanh trên cùng"; bảng token thêm dòng `sidebar-*` (trỏ tới
  token nào); bảng component thêm `Sidebar` và `AppShell`, `FormAlert` (biến thể `success`); mục Planned bỏ
  `AppShell` và `BottomTabBar`.
- [ ] **Step 4:** `CLAUDE.md`: thêm vào "Already shared": `FormAlert variant="success"`, Sidebar (shadcn) trong
  `shared/ui`, `useIsMobile`, `AppShell` (widget), `SETTINGS_SECTIONS` (thêm mục cài đặt).
- [ ] **Step 5:** Kiểm tra tay bằng Playwright (Chromium có sẵn) với `pnpm dev` của web và backend nếu chạy được
  local: chụp `/settings/security` ở 1280px và 375px (ngăn kéo mở), sáng và tối; xem không có lỗi console. Nếu backend
  không chạy được thì chụp với API giả và ghi rõ.
- [ ] **Step 6:** Commit `Docs: AUTH-18 xong; sidebar và Cài đặt trong design system`.
