# Thiết kế: Đổi mật khẩu, khung ứng dụng có sidebar và trang Cài đặt (AUTH-18)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 02/12/2026 |
| Trạng thái | Đã duyệt, đã triển khai |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 7 "Đổi mật khẩu khi đang đăng nhập", mục 9 cấu trúc code, mục 10 checklist) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-18 |

## 1. Mục đích

Người dùng đang đăng nhập chưa có cách đổi mật khẩu; cách duy nhất là "Quên mật khẩu" qua email. AUTH-18 thêm đổi
mật khẩu (cần mật khẩu hiện tại, xong thì đăng xuất các thiết bị khác).

Cùng lúc, web chưa có khung cho trang sau đăng nhập: trang chủ chỉ là một card giữa màn hình, nút đăng xuất nằm trong
card. Người dùng yêu cầu:

- Một **khung ứng dụng dùng chung cho mọi trang sau đăng nhập**, dùng component Sidebar của shadcn, ở mọi kích thước
  màn hình (phương án B: mobile mở sidebar dạng ngăn kéo bằng nút ☰).
- Một **khu Cài đặt** là trang riêng, chia thành nhiều mục; **mỗi mục là một trang con có route riêng**; mỗi trang con
  gồm nhiều khối (card) để sau này thêm loại cài đặt mới dễ dàng. Đổi mật khẩu là khối đầu tiên, trong mục Bảo mật.

Những việc tiếp theo sẽ gắn vào đúng chỗ này: AUTH-19 (phiên đăng nhập), AUTH-33 (liên kết Google), AUTH-41 (passkey)
là các khối mới trong `/settings/security`; hồ sơ, thông báo… là các mục mới.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- `POST /api/v1/auth/change-password` (endpoint có sẵn của Better Auth) dùng được từ web, và được TOX siết thêm:
  - mật khẩu mới qua cùng chính sách như đăng ký/đặt lại (12–128 ký tự, blocklist, trùng email, HIBP);
  - luôn thu hồi các phiên khác, client không tắt được;
  - giới hạn số lần nhập sai mật khẩu hiện tại theo tài khoản;
  - đổi thành công thì gửi thư "Mật khẩu TOX của bạn vừa được thay đổi" (template có sẵn từ AUTH-17).
- Khung ứng dụng (`AppShell`) với sidebar shadcn: logo, menu chính, Cài đặt, thông tin người dùng và nút đăng xuất.
  Desktop: sidebar thu gọn được về dạng icon. Mobile (< 768px): thanh trên cùng có nút ☰ mở sidebar dạng ngăn kéo.
- Khu Cài đặt `/settings` có menu các mục lấy từ **một mảng cấu hình**; `/settings` chuyển sang mục đầu tiên;
  `/settings/security` là mục đầu tiên, có khối "Đổi mật khẩu".
- Thêm một mục cài đặt mới = thêm một dòng vào mảng cấu hình + một trang + một route. Thêm một khối vào mục có sẵn = thêm
  một card vào trang của mục đó. Không phải sửa khung.

**Ngoài phạm vi**

- Danh sách phiên đăng nhập, thu hồi từng phiên (AUTH-19); liên kết Google (AUTH-33); passkey (AUTH-41).
- Đặt mật khẩu lần đầu cho tài khoản chỉ có Google/passkey (AUTH-45). Hiện mọi tài khoản đều có mật khẩu.
- Ghi `auth_event` khi đổi mật khẩu (AUTH-20).
- Middleware `requireFreshSession` (AUTH-06): đổi mật khẩu đã bắt nhập mật khẩu hiện tại, đúng mục 7 ("yêu cầu mật khẩu
  hiện tại **hoặc** fresh session").
- Trang thật cho Kho đề, Luyện tập…: vẫn là trang "sắp ra mắt", chỉ được đặt trong khung mới.
- Thanh tab dưới đáy (`BottomTabBar`) trên mobile: người dùng chọn phương án B, không làm.

**Điều không được xảy ra**

- Đổi được mật khẩu sang mật khẩu bị chính sách cấm (vượt qua blocklist/HIBP bằng `/change-password`).
- Giữ được phiên khác sau khi đổi (ví dụ gửi `revokeOtherSessions: false`).
- Đoán mật khẩu hiện tại không giới hạn khi đã chiếm được một phiên.
- Trang Cài đặt hiện ra (dù thoáng qua) cho người chưa đăng nhập.
- Màu cứng trong component sidebar của shadcn (`pnpm check:tokens` phải pass).

## 3. Phương án đã cân nhắc

**Phạm vi sidebar** (người dùng chọn): khung chung cho mọi trang sau đăng nhập, không phải menu riêng của khu Cài đặt.

**Mobile**

| Phương án | Ưu | Nhược |
| --- | --- | --- |
| A. Sidebar trên desktop, thanh tab dưới đáy trên mobile | Đúng quy tắc 13 của DESIGN.md; mục chính cách một lần chạm | Thêm component `BottomTabBar`, phải chốt 5 mục |
| **B. Sidebar shadcn mọi kích thước, mobile là ngăn kéo mở bằng ☰ (đã chọn)** | Ít code, đúng nguyên bản shadcn | Sửa quy tắc 13; trên điện thoại chuyển trang tốn hai lần chạm |

Đã loại: tự viết sidebar (trái yêu cầu dùng shadcn).

**Đổi mật khẩu ở backend**

| Phương án | Đánh giá |
| --- | --- |
| **Dùng endpoint `/change-password` của Better Auth, siết bằng before/after hook (đã chọn, là quyết định của người viết)** | Giống cách đã làm cho `/reset-password` và `/sign-in/email`; Better Auth lo băm, so mật khẩu, thu hồi phiên, cấp phiên mới trong transaction |
| Tự viết endpoint Express riêng | Lặp lại logic phiên/cookie của Better Auth, dễ sai |

## 4. Backend

### 4.1 Hành vi có sẵn của Better Auth 1.7.29 (`/change-password`)

- Body `{ currentPassword, newPassword, revokeOtherSessions? }`, cần phiên (`sensitiveSessionMiddleware`, không dùng
  cookie cache).
- Kiểm tra độ dài mật khẩu mới (12–128), so mật khẩu hiện tại; sai thì 400 `INVALID_PASSWORD`. Tài khoản không có mật
  khẩu thì 400 `CREDENTIAL_ACCOUNT_NOT_FOUND`.
- `revokeOtherSessions: true`: xóa **mọi** phiên của user rồi tạo phiên mới, đặt lại cookie cho request này (thiết bị
  đang dùng vẫn đăng nhập).
- Rate limit mặc định theo IP: 3 request/10 giây.

### 4.2 Siết thêm (hooks.ts, theo mẫu `beforeResetPassword` / `beforeSignIn`)

Before hook cho `POST /change-password`, theo thứ tự:

1. Lấy phiên bằng `getSessionFromCtx(ctx)`. Không có phiên thì `return` để endpoint tự trả 401.
2. **Ép `revokeOtherSessions = true`** trên body (ghi đè giá trị client gửi). Nếu Better Auth không cho sửa body trong
   before hook thì trả 400 khi client gửi khác `true`; người lập kế hoạch kiểm tra cách nào chạy được bằng test.
3. **Giới hạn nhập sai theo user**: bộ đếm trong bộ nhớ theo `userId`, **5 lần sai trong 15 phút** thì từ chối 429
   `CHANGE_PASSWORD_THROTTLED` kèm `retryAfter` và header `Retry-After`, không so mật khẩu. Bộ đếm riêng, **không**
   dùng chung `signInThrottle` (để kẻ có phiên không làm khóa đăng nhập của chủ tài khoản). Cùng hạn chế đã biết của
   AUTH-16: restart thì về 0 (AUTH-52).
4. Mật khẩu mới là chuỗi 12–128 ký tự thì chạy `assertPasswordAllowed(newPassword, session.user.email)`; vi phạm thì
   400 với mã chính sách (`PASSWORD_TOO_COMMON`…), trước khi endpoint chạy. Dữ liệu sai kiểu/độ dài thì để endpoint trả
   lỗi chuẩn.

After hook cho `/change-password`:

- Kết quả là `INVALID_PASSWORD`: tính một lần sai cho user.
- Thành công: xóa bộ đếm sai của user; gửi `passwordChangedMessage(user)` qua `sendInBackground`; xóa bộ đếm
  `signInThrottle` của email (chủ tài khoản vừa chứng minh biết mật khẩu, giống AUTH-17).
- Lỗi khác: không tính.

Rate limit theo IP: thêm `"/change-password": { window: 900, max: 10 }` vào `customRules` (thay 3/10 giây mặc định,
giống lý do của `/sign-in/email`).

Không bắt CAPTCHA cho `/change-password`: đã cần phiên hợp lệ và có giới hạn theo user.

### 4.3 Test backend (Vitest, theo mẫu `resetPassword.test.ts`)

- Đổi thành công: đăng nhập được bằng mật khẩu mới, không bằng mật khẩu cũ; phiên hiện tại (cookie mới) vẫn dùng được;
  phiên khác bị thu hồi; có thư "mật khẩu đã thay đổi".
- Gửi `revokeOtherSessions: false` vẫn thu hồi phiên khác.
- Mật khẩu hiện tại sai: 400 `INVALID_PASSWORD`, không gửi thư.
- Mật khẩu mới vi phạm chính sách (phổ biến, chứa "tox", trùng email): 400 đúng mã, mật khẩu không đổi.
- Sai 5 lần: lần thứ 6 nhận 429 `CHANGE_PASSWORD_THROTTLED` kể cả đúng mật khẩu hiện tại; user khác không bị ảnh hưởng.
- Không có phiên: 401.

## 5. Web

### 5.1 Khung ứng dụng (sidebar shadcn)

- Thêm component Sidebar của shadcn (và các phần nó cần: Sheet, Tooltip, Separator, Skeleton, hook `useIsMobile`) vào
  `shared/ui` theo `components.json`. Điểm chia mobile là 768px (`md`), khớp DESIGN.md.
- **Token:** thêm `--sidebar`, `--sidebar-foreground`, `--sidebar-primary`, `--sidebar-primary-foreground`,
  `--sidebar-accent`, `--sidebar-accent-foreground`, `--sidebar-border`, `--sidebar-ring` vào `index.css`, mỗi biến trỏ
  tới token có sẵn (ví dụ `--sidebar: var(--card)`, `--sidebar-accent: var(--muted)`,
  `--sidebar-primary: var(--primary)`, `--sidebar-ring: var(--ring)`), sáng/tối tự theo. Không thêm màu mới. Ghi các
  token này vào DESIGN.md.
- Chỉnh component shadcn cho đúng design system: cỡ chữ theo thang `text-label`/`text-body` (không dùng `text-sm`), mục
  menu cao ≥ 44px, icon lucide stroke 1.75, mục đang chọn có `aria-current="page"` và nền `sidebar-accent` + chữ
  `primary` (không chỉ dựa vào màu: kèm thanh dọc hoặc chữ đậm).
- Widget `widgets/app-shell` (`AppShell`): `SidebarProvider` + `Sidebar collapsible="icon"` + `SidebarInset` chứa thanh
  trên cùng (`SidebarTrigger`, trên mobile thêm logo) và `<Outlet />`.
  - Header sidebar: `Logo` (full khi mở, mark khi thu gọn), link về `/`.
  - Nhóm "Học tập": Trang chủ (`/`), Kho đề (`/tests`), Luyện theo Part (`/practice`), Mini test (`/mini-test`),
    Lịch sử làm bài (`/history`).
  - Cuối sidebar: Cài đặt (`/settings`), rồi khối người dùng (tên, email) và nút "Đăng xuất" (chuyển từ card ở trang
    chủ sang đây, dùng `useSignOut` sẵn có; pending "Đang đăng xuất…").
  - Danh sách mục menu nằm trong một mảng cấu hình của widget, không viết lặp từng mục.
  - Mobile: bấm một mục thì đóng ngăn kéo.
  - Trạng thái mở/thu gọn trên desktop: dùng cơ chế cookie mặc định của shadcn.
- Sửa quy tắc 13 và mục "Planned" (bỏ `BottomTabBar`, thêm `AppShell` đã làm) trong DESIGN.md.

### 5.2 Khung nào cho trang nào

| Trang | Khung |
| --- | --- |
| `/` đã đăng nhập (home) | AppShell |
| `/` chưa đăng nhập (landing) | Không (giữ nguyên) |
| `/settings/*` | AppShell, bọc `RequireAuth` |
| Trang "sắp ra mắt" (`/tests`, `/practice`, `/mini-test`, `/history`) | AppShell nếu đã đăng nhập, trang trơn như hiện nay nếu chưa (landing có link tới các trang này) |
| `/premium`, `/contact`, `/terms`, `/privacy` | Như dòng trên |
| `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email` | Không (giữ `AuthPageShell`) |

Cách làm (quyết định của người viết): một layout route trong `app/` (ví dụ `AppLayout`) hiện `AppShell` khi có phiên,
chỉ `<Outlet />` khi không; khi session đang tải thì không hiện gì (như `RootPage` hiện tại). `/settings/*` thêm
`RequireAuth` để người chưa đăng nhập về `/login?redirectTo=…`.

Trang chủ bỏ nút "Đăng xuất" trong card (đã có ở sidebar) và bỏ `main` bọc ngoài nếu AppShell đã có `main`
(chỉ một `<main>` mỗi trang).

### 5.3 Khu Cài đặt

Route:

```
/settings            → chuyển (replace) sang mục đầu tiên: /settings/security
/settings/security   → trang Bảo mật
/settings/<mục khác> → sau này
```

- Thêm `ROUTES.settings = '/settings'` và `ROUTES.settingsSecurity = '/settings/security'`.
- Mảng cấu hình các mục (ví dụ `SETTINGS_SECTIONS`): mỗi phần tử `{ path, title, description, icon }`. Menu mục cài đặt
  và redirect của `/settings` đều đọc từ mảng này. Router ghép `path` với trang tương ứng.
- `pages/settings` (layout): tiêu đề `text-h1` "Cài đặt", menu các mục, `<Outlet />`.
  - Desktop (≥ 768px): menu dọc bên trái (khoảng 200–240px), nội dung bên phải, rộng tối đa khoảng 720px.
  - Mobile: menu là dãy tab ngang cuộn được ở trên nội dung.
  - Mục đang mở có `aria-current="page"`. `<title>` của tài liệu ghi "<Mục> · Cài đặt · TOX" nếu dự án đã có cách đặt
    title; nếu chưa có thì bỏ qua.
- `pages/settings-security`: tiêu đề mục `text-h2` "Bảo mật" + mô tả ngắn, rồi danh sách khối. Hiện có một khối:
  `ChangePasswordCard`.
- Mỗi khối là một `Card` (`CardHeader` với `CardTitle` + `CardDescription`, `CardContent`), đặt trong `features/`
  của chính nó. Không tạo component "SettingsBlock" riêng khi `Card` đã đủ; nếu tới khối thứ hai thấy lặp thì mới tách
  vào `shared/ui` (theo quy tắc không copy-paste của CLAUDE.md).

Phác thảo desktop:

```
┌──────────┬──────────────────────────────────────────────┐
│ TOX      │ ☰                                            │
│          │ Cài đặt                                      │
│ Trang chủ│ ┌────────────┬─────────────────────────────┐ │
│ Kho đề   │ │ ▍Bảo mật   │ Bảo mật                     │ │
│ Luyện tập│ │            │ Mật khẩu và cách đăng nhập. │ │
│ Mini test│ │            │ ┌─────────────────────────┐ │ │
│ Lịch sử  │ │            │ │ Đổi mật khẩu            │ │ │
│          │ │            │ │ Mật khẩu hiện tại [   ] │ │ │
│ ──────── │ │            │ │ Mật khẩu mới      [   ] │ │ │
│ Cài đặt  │ │            │ │ ▮▮▮▯ Khá mạnh           │ │ │
│ Hoa N.   │ │            │ │ [Đổi mật khẩu]          │ │ │
│ Đăng xuất│ │            │ └─────────────────────────┘ │ │
└──────────┴─┴────────────┴─────────────────────────────┴─┘
```

### 5.4 Form đổi mật khẩu (`features/change-password`)

- ~~Ô ẩn `autocomplete="username"` chứa email~~ (bỏ sau review, xem dòng dưới).
- "Mật khẩu hiện tại": `PasswordInput`, bắt buộc, **không cho tự điền** (người dùng chốt 02/12/2026): `autocomplete="off"`,
  `data-1p-ignore`, `data-lpignore`, `data-bwignore`, không có ô username ẩn. Lý do: trên máy đang đăng nhập sẵn
  (máy dùng chung), trình duyệt tự điền mật khẩu đã lưu thì người khác chỉ cần gõ mật khẩu mới là chiếm được tài khoản.
- "Mật khẩu mới": `NewPasswordField` (đã có thanh đo độ mạnh), `autocomplete="new-password"`, `newPasswordSchema`.
  Không có ô nhập lại (giống đăng ký/đặt lại; có nút hiện/ẩn).
- Kiểm tra phía client thêm: mật khẩu mới khác mật khẩu hiện tại ("Mật khẩu mới phải khác mật khẩu hiện tại.").
- Câu giải thích dưới tiêu đề khối: "Sau khi đổi, các thiết bị khác sẽ bị đăng xuất."
- Gọi qua `useMutation` (`authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true })`,
  `throwIfAuthError`). `busy = isSubmitting || mutation.isPending`; nút "Đổi mật khẩu", pending "Đang đổi mật khẩu…".
  Không có CAPTCHA.
- Lỗi:
  - `INVALID_PASSWORD` → lỗi ở ô "Mật khẩu hiện tại": "Mật khẩu hiện tại không đúng."
  - Mã trong `PASSWORD_ERROR_MESSAGES` → lỗi ở ô "Mật khẩu mới".
  - `CHANGE_PASSWORD_THROTTLED` → `FormAlert` "Bạn nhập sai nhiều lần. Vui lòng thử lại sau X phút." (làm tròn lên,
    tối thiểu 1 phút), kèm link "Quên mật khẩu?" tới `/forgot-password`.
  - 429 khác → `RATE_LIMITED_MESSAGE`.
  - 401 (phiên hết hạn) → làm mới session; `RequireAuth` đưa về `/login?redirectTo=/settings/security`.
  - Khác → `FormAlert` "Không đổi được mật khẩu. Vui lòng thử lại."
- Thành công: xóa trắng form, hiện thông báo thành công trong khối (`role="status"`, icon check + "Đã đổi mật khẩu.
  Các thiết bị khác đã được đăng xuất."), người dùng vẫn ở lại trang. Làm mới session (`refetch`) vì server đã cấp
  cookie phiên mới. Thông báo mất khi người dùng gõ lại vào form.
- Nếu cần khung báo thành công dùng chung (hiện `FormAlert` chỉ là kiểu lỗi), thêm biến thể vào `shared/ui` thay vì
  viết riêng trong feature.

### 5.5 Test web (Vitest + Testing Library)

- Form: gửi đúng `{ currentPassword, newPassword, revokeOtherSessions: true }`; hai `fireEvent.click` liền nhau chỉ gửi
  một request; nút khóa và hiện "Đang đổi mật khẩu…" khi đang gửi; từng loại lỗi hiện đúng chỗ (mục 5.4); thành công
  thì xóa form và hiện thông báo; mật khẩu mới trùng mật khẩu hiện tại bị chặn phía client.
- Settings: `/settings` chuyển sang `/settings/security`; menu mục đánh dấu `aria-current`; chưa đăng nhập vào
  `/settings/security` thì về `/login?redirectTo=%2Fsettings%2Fsecurity`.
- AppShell: hiện tên người dùng, mục menu đang chọn có `aria-current="page"`, bấm "Đăng xuất" gọi sign-out một lần (hai
  click liền nhau); trang "sắp ra mắt" có sidebar khi đã đăng nhập và không có khi chưa.
- `pnpm check:tokens`, `pnpm lint`, `pnpm typecheck`, `pnpm arch` (steiger) đều pass.

## 6. Tài liệu cần cập nhật khi xong

- `docs/tasks/auth.md`: AUTH-18 `[x]`, ghi lệch (không dùng fresh session; giới hạn sai theo user 5 lần/15 phút), lịch sử.
- `docs/architecture/auth.md`: mục 7 (đổi mật khẩu), mục 3.3 (ngưỡng mới), mục 9 (`pages/settings`,
  `pages/settings-security`, `features/change-password`, `widgets/app-shell` thay cho `pages/security-settings`).
- `docs/design/DESIGN.md`: quy tắc 13 (sidebar mọi kích thước, mobile dạng ngăn kéo), token `sidebar-*`, `AppShell`
  vào bảng component, bỏ `BottomTabBar` khỏi danh sách dự kiến.
- `CLAUDE.md`: thêm các thành phần dùng chung mới vào danh sách "Already shared".

## 7. Quyết định của người viết (người dùng kiểm lại khi đọc)

1. Dùng endpoint của Better Auth + hook, không tự viết endpoint.
2. Không bắt fresh session; không CAPTCHA cho đổi mật khẩu.
3. Giới hạn nhập sai mật khẩu hiện tại: 5 lần/15 phút theo user, bộ đếm riêng; rate limit IP 10 request/15 phút.
4. Đổi thành công thì mở khóa đăng nhập theo email (xóa `signInThrottle`).
5. Không có ô nhập lại mật khẩu mới.
6. Trang "sắp ra mắt" và các trang công khai khác có sidebar khi đã đăng nhập.
7. Menu chính gồm 5 mục học tập + Cài đặt; Premium không nằm trong sidebar.
8. Khu Cài đặt: menu dọc trên desktop, tab ngang trên mobile; `/settings` chuyển sang mục đầu tiên.
9. Mỗi khối dùng `Card` có sẵn, chưa tách component khối riêng.

## 8. Để lại cho người lập kế hoạch

- Cách cài component shadcn (CLI hay chép tay) và gói Radix cần thêm; giữ `Button`/`Input` hiện có, không để CLI ghi đè.
- Cách ép `revokeOtherSessions` trong before hook (sửa body hay từ chối), chứng minh bằng test.
- Tên file/slice cụ thể, chia commit.
