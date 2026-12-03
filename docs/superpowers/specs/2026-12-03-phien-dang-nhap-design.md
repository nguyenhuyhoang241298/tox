# Thiết kế: Phiên đăng nhập trong trang Bảo mật (AUTH-19) và middleware phiên (AUTH-06)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 03/12/2026 |
| Trạng thái | Đã duyệt, đã triển khai |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 2.2 "Gắn vào Express", mục 9 cấu trúc code) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-06, AUTH-19 |

## 1. Mục đích

- **AUTH-19.** Người dùng chưa xem được mình đang đăng nhập ở những thiết bị nào, và không có cách đăng xuất một máy
  khác (máy ở phòng học, máy bị mất). Thêm khối "Phiên đăng nhập" vào `/settings/security`: liệt kê phiên, đánh dấu
  phiên hiện tại, đăng xuất từng phiên khác hoặc tất cả phiên khác. Đăng xuất phiên hiện tại đã có (nút ở sidebar từ
  AUTH-18).
- **AUTH-06.** Các API ngoài `/api/v1/auth` chưa có cách lấy người dùng hiện tại. Thêm `requireSession` và
  `requireFreshSession` để các module sau dùng; AUTH-33 (hủy liên kết Google) và AUTH-41 (xóa passkey) cần
  `requireFreshSession`.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Khối "Phiên đăng nhập" trong `/settings/security`, dưới khối "Đổi mật khẩu":
  - mỗi phiên còn hạn một dòng: thiết bị (trình duyệt + hệ điều hành đọc từ user agent), IP, lần hoạt động gần nhất;
  - phiên hiện tại lên đầu, có nhãn "Thiết bị này", không có nút đăng xuất ở dòng đó;
  - các phiên khác sắp theo hoạt động gần nhất, mỗi dòng có nút "Đăng xuất";
  - nút "Đăng xuất khỏi các thiết bị khác" khi có ít nhất một phiên khác.
- `requireSession` và `requireFreshSession` ở `backend/src/common/middleware/`, có test.

**Ngoài phạm vi**

- Đổi thời hạn phiên (đang là mặc định 7 ngày của Better Auth; thiết kế gốc ghi 30 ngày). Để task riêng.
- Ghi `auth_event` khi thu hồi phiên (AUTH-20), email báo khi có đăng nhập mới.
- Vị trí địa lý theo IP.
- Gắn middleware vào route có sẵn (`/api/v1/users` là code mẫu của template, không đụng).

**Điều không được xảy ra**

- Thu hồi được phiên của người khác.
- Phiên đã bị thu hồi vẫn dùng tiếp được (kể cả trong vài giây, do cache).
- Lộ cookie đã ký ra JavaScript (token trần thì Better Auth có trả, xem mục 3).
- Gửi hai request khi bấm đúp nút đăng xuất (quy tắc chung trong `CLAUDE.md`).

## 3. Phương án đã cân nhắc

- **A. Dùng endpoint có sẵn của Better Auth (đã chọn).** `GET /list-sessions`, `POST /revoke-session` (theo
  token), `POST /revoke-other-sessions`; web gọi qua `authClient`. Ít code nhất. Đánh đổi:
  - `/list-sessions` trả token trần của từng phiên cho trình duyệt. Cookie phiên có chữ ký HMAC và TOX không bật plugin
    `bearer`, nên token trần không dùng thay cookie được; chấp nhận.
  - `/list-sessions` đòi phiên "fresh". Người dùng chọn **tắt kiểm tra fresh của Better Auth** (`freshAge: 0`) để danh
    sách luôn hiện; xem mục 4.1.
- **B. Tự viết `/api/v1/sessions`** (trả `id`, không token; thu hồi theo `id`; chặn endpoint của Better Auth). An
  toàn hơn một bậc, thêm khoảng nửa ngày. Không chọn.

## 4. Backend

### 4.1 Cấu hình phiên

`auth.ts` thêm `session: { freshAge: 0 }`, kèm chú thích: tắt kiểm tra fresh của Better Auth để `/list-sessions` luôn
dùng được; thao tác nhạy cảm tự kiểm tra bằng `requireFreshSession` hoặc hook. Hệ quả cần ghi lại:

- `/unlink-account` của Better Auth (đang dùng `freshSessionMiddleware`) **không còn** đòi phiên fresh. AUTH-33 phải
  tự chặn (before hook dùng chung hàm kiểm tra fresh của mục 4.2). Ghi vào dòng AUTH-33 trong file task.
- `expiresIn`, `updateAge` giữ mặc định (7 ngày, 1 ngày).

Rate limit: thêm `customRules` cho `/revoke-session` và `/revoke-other-sessions` (30 request/phút/IP) để mặc định của
Better Auth không chặn người dùng bấm đăng xuất vài máy liên tiếp. `/list-sessions` giữ mặc định.

### 4.2 `requireSession` và `requireFreshSession` (AUTH-06)

File `backend/src/common/middleware/requireSession.ts`:

- `requireSession`: `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`; không có phiên thì 401 với
  `ServiceResponse.failure("Bạn cần đăng nhập", null, 401)`; có thì gắn `res.locals.session` (`{ user, session }`, có
  kiểu) rồi `next()`. Lỗi từ Better Auth chuyển cho `next(err)`.
- `requireFreshSession({ maxAgeSeconds = 600 } = {})`: như trên, rồi nếu `now - session.createdAt >= maxAgeSeconds`
  thì 403 với mã `SESSION_NOT_FRESH` (cùng mã Better Auth dùng, web xử lý một kiểu). Ngưỡng 10 phút theo thiết kế
  gốc, **không** phụ thuộc `freshAge` của Better Auth.
- Hàm thuần `isSessionFresh(createdAt, maxAgeSeconds, now)` export riêng để before hook của AUTH-33/41 dùng lại.
- Không bật cookie cache của Better Auth, nên `getSession` luôn đọc DB: phiên vừa thu hồi bị từ chối ngay.

Chưa route nào dùng hai middleware này; test gắn chúng vào một app Express nhỏ trong file test.

### 4.3 Test backend

- `requireSession`: không cookie → 401; cookie sai chữ ký → 401; phiên đã thu hồi → 401; phiên hợp lệ → handler thấy
  đúng `user.id`.
- `requireFreshSession`: phiên vừa đăng nhập → qua; sửa `session.created_at` trong DB lùi 11 phút → 403
  `SESSION_NOT_FRESH`; `maxAgeSeconds` tùy chỉnh được tôn trọng.
- Phiên (tích hợp, qua `app`): đăng nhập 2 lần → `/list-sessions` trả 2 phiên, kể cả khi phiên đã quá 1 ngày tuổi
  (khóa `freshAge: 0`); `/revoke-session` với token của phiên kia → phiên kia nhận 401 ở `/get-session`, phiên này vẫn
  dùng được; token của user khác → user khác vẫn đăng nhập; `/revoke-other-sessions` → chỉ còn phiên hiện tại.

## 5. Web

### 5.1 Cấu trúc

Feature mới `web/src/features/sessions/` (FSD, cùng kiểu `features/change-password`):

- `model/use-sessions.ts`: `useSessionsQuery()` (`useQuery`, key `['auth', 'sessions']`, gọi
  `authClient.listSessions()` qua `throwIfAuthError`); `useRevokeSession()` và `useRevokeOtherSessions()`
  (`useMutation`, xong thì invalidate key trên).
- `lib/describe-user-agent.ts`: hàm thuần đọc user agent ra "Chrome trên Windows", "Safari trên iPhone"… Nhận diện
  Edge, Opera, Chrome, Firefox, Safari, Samsung Internet; Windows, macOS, iOS/iPadOS, Android, Linux, ChromeOS. Không
  đọc được thì "Thiết bị không xác định". **Quyết định của Claude:** tự viết (khoảng 30 dòng, có test bảng) thay vì
  thêm thư viện, vì chỉ cần nhãn thô.
- `ui/sessions-card.tsx`: card "Phiên đăng nhập", gắn vào `SecuritySettingsPage`.

Phiên hiện tại xác định bằng `session.id` từ `authClient.useSession()`. `entities/session` thêm `sessionId` vào kết quả
`useSession()` thay vì gọi `authClient` trực tiếp trong feature.

### 5.2 Giao diện

```
┌ Phiên đăng nhập ─────────────────────────────────────────┐
│ Các thiết bị đang đăng nhập vào tài khoản của bạn.       │
│                                                          │
│ 🖥  Chrome trên Windows          [Thiết bị này]           │
│     113.161.x.x · Đang hoạt động                         │
│ ──────────────────────────────────────────────────────── │
│ 📱  Safari trên iPhone                    [Đăng xuất]     │
│     14.231.x.x · Hoạt động 2 ngày trước                  │
│ ──────────────────────────────────────────────────────── │
│                     [Đăng xuất khỏi các thiết bị khác]   │
└──────────────────────────────────────────────────────────┘
```

- Icon `Monitor` / `Smartphone` / `Tablet` (lucide) theo loại thiết bị; nhãn "Thiết bị này" dùng `Badge`.
- IP hiện đầy đủ (người dùng cần nhận ra mạng của mình). Không có IP thì bỏ phần đó.
- Thời gian tương đối từ `updatedAt` bằng `Intl.RelativeTimeFormat('vi')`; phiên hiện tại ghi "Đang hoạt động".
- Đang tải: `Skeleton` 2 dòng. Lỗi tải: `FormAlert` "Không tải được danh sách phiên." kèm nút "Thử lại".
- Nút "Đăng xuất" từng dòng: `secondary`, khi đang gửi ghi "Đang đăng xuất…" và khóa; mỗi dòng khóa riêng (biến
  `variables` của mutation), các dòng khác vẫn bấm được.
- Nút "Đăng xuất khỏi các thiết bị khác": `secondary`, ẩn khi không có phiên khác; đang gửi ghi "Đang đăng xuất…".
- Thành công: `FormAlert variant="success"` ("Đã đăng xuất thiết bị." / "Đã đăng xuất khỏi các thiết bị khác."),
  danh sách tải lại. Lỗi: `FormAlert` với `toAuthErrorMessage` (429 dùng `RATE_LIMITED_MESSAGE`).
- **Quyết định của Claude:** không hộp thoại xác nhận. Đăng xuất một máy khác không mất dữ liệu, máy đó đăng nhập lại
  được; dự án cũng chưa có component dialog.
- Chỉ dùng token và component có sẵn theo `docs/design/DESIGN.md`; `pnpm check:tokens` phải pass.

### 5.3 Test web

- `describeUserAgent`: bảng UA mẫu → nhãn và loại thiết bị.
- `SessionsCard`: phiên hiện tại lên đầu, không có nút đăng xuất; phiên khác sắp theo `updatedAt`; bấm "Đăng xuất" gửi
  đúng token và danh sách tải lại; hai `fireEvent.click` liền nhau chỉ gửi một request (cho cả hai nút); nút "các
  thiết bị khác" ẩn khi chỉ có một phiên; trạng thái tải, lỗi, thử lại; 429 hiện `RATE_LIMITED_MESSAGE`.

## 6. Tài liệu cập nhật khi xong

- `docs/tasks/auth.md`: AUTH-06, AUTH-19 `[x]`; dòng AUTH-33 ghi "phải tự kiểm tra fresh (freshAge: 0)".
- `docs/architecture/auth.md`: mục 2.2 (middleware thật, `freshAge: 0`), mục 9 (`features/sessions`), lịch sử thay
  đổi.
- `CLAUDE.md`: thêm `requireSession`/`requireFreshSession`, `isSessionFresh`, `describeUserAgent` (nếu chuyển vào
  `shared/lib`) vào danh sách đã dùng chung.

## 7. Để lại cho người triển khai

- Tên chính xác của hàm client (`authClient.listSessions`, `revokeSession`, `revokeOtherSessions`) và kiểu trả về:
  đối chiếu Better Auth `1.7.29`.
- Chuỗi user agent mẫu cho test.
