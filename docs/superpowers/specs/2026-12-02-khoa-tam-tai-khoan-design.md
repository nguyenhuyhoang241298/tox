# Thiết kế: Giới hạn đăng nhập sai và khóa tạm theo tài khoản (AUTH-16)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 02/12/2026 |
| Trạng thái | Chờ duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 3.2, 3.3; mục 7 phần việc để lại) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): AUTH-16 |

## 1. Mục đích

Trang đăng nhập đã chạy thật trên `tox.io.vn` nhưng chỉ giới hạn theo IP (`/sign-in/email` 20 request/phút/IP).
Credential stuffing dùng nhiều IP nên đoán được mật khẩu của một tài khoản không giới hạn. AUTH-16 thêm giới hạn
**theo tài khoản** (theo email đăng nhập), đúng ngưỡng ở mục 3.3: chờ tăng dần sau 5 lần sai, khóa 15 phút sau 10 lần
sai, mở khóa được bằng quên mật khẩu.

AUTH-15 và AUTH-17 cũng hẹn làm cùng AUTH-16 việc làm đều thời gian phản hồi giữa email có/không có tài khoản ở đăng ký
và quên mật khẩu; gộp vào đây.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- Mỗi email đăng nhập (đã trim + lowercase) có bộ đếm lần sai, kể cả email không có tài khoản.
- Từ lần sai thứ 5: lần thử tiếp theo phải chờ 1s, 2s, 4s, 8s, 16s (lần sai thứ 5…9) tính từ lần sai gần nhất; thử sớm
  hơn thì bị từ chối ngay (429), không kiểm tra mật khẩu.
- Lần sai thứ 10: khóa 15 phút; mọi lần thử trong lúc khóa bị từ chối (429), kể cả đúng mật khẩu.
- Trang `/login` báo rõ trạng thái (người dùng chọn phương án B):
  - Đang chờ: "Bạn nhập sai nhiều lần. Vui lòng chờ X giây rồi thử lại."
  - Đang khóa: "Tài khoản tạm khóa do nhập sai mật khẩu nhiều lần. Thử lại sau X phút hoặc đặt lại mật khẩu." kèm link
    `/forgot-password`.
- Đặt lại mật khẩu thành công thì xóa bộ đếm của email đó (mở khóa ngay).
- `/request-password-reset` và `/sign-up/email` có thời gian phản hồi tối thiểu cố định, để nhánh có/không có tài khoản
  không phân biệt được qua thời gian.

**Ngoài phạm vi**

- CAPTCHA (AUTH-12). Mục 3.3 bắt CAPTCHA từ lần sai thứ 5; tạm chỉ dùng chờ tăng dần, thêm CAPTCHA ở AUTH-12.
- Ghi `auth_event` khi khóa (AUTH-20).
- Lưu bộ đếm ngoài bộ nhớ (DB/Redis, AUTH-52).
- Thư báo "tài khoản của bạn bị khóa tạm" (không làm: kẻ tấn công khóa liên tục sẽ thành spam hộp thư nạn nhân).
- Giới hạn cho đăng nhập Google/passkey (chưa có).

**Điều không được xảy ra**

- Lộ email có tài khoản hay không: email không có tài khoản phải bị đếm, chờ và khóa y hệt; thông điệp, mã lỗi, status và
  thời gian giống nhau.
- Kiểm tra (băm) mật khẩu khi đang chờ/khóa: từ chối phải xảy ra **trước** Argon2id (mục 3.2, chống DoS).
- Gửi nhiều request song song vượt ngưỡng: 100 request cùng lúc trên một email lọt tối đa 5 lần đoán.
- Khóa vĩnh viễn, hoặc khóa không tự hết.
- Bộ nhớ phình vô hạn khi bị gửi email ngẫu nhiên.
- Log chứa email đầy đủ hoặc mật khẩu.

## 3. Cách làm (approaches)

**Lưu bộ đếm** (Claude chọn, người dùng giao quyền quyết):

| Cách | Đánh đổi | Kết quả |
| --- | --- | --- |
| **Trong bộ nhớ, sau một interface** (giống `createEmailLimiter` của quên mật khẩu) | Ít code, đồng bộ cách hiện có; production 1 instance. Restart/deploy thì bộ đếm về 0 (kẻ tấn công không tự gây restart được, chỉ được thêm ≤ 10 lượt mỗi lần deploy). Interface để đổi sang Redis ở AUTH-52 | **Chọn** |
| Bảng PostgreSQL | Giữ qua restart, chạy được nhiều instance; mỗi lần sai là một lần ghi DB, tức tải ghi do chính kẻ tấn công tạo ra | Bỏ (lúc này) |
| `rateLimit` có sẵn của Better Auth | Khóa theo IP + đường dẫn, không theo email trong body | Bỏ |

**Chờ tăng dần** (Claude chọn):

| Cách | Đánh đổi | Kết quả |
| --- | --- | --- |
| **Từ chối sớm**: chưa tới giờ thì trả 429 ngay kèm số giây còn lại | Không giữ kết nối; người dùng thấy rõ phải chờ bao lâu | **Chọn** |
| Server `sleep` 1s, 2s, 4s… rồi mới xử lý | Mỗi request bị giữ là một kết nối treo; người dùng không biết vì sao chậm | Bỏ |

**Khi đang khóa báo gì** (người dùng chọn **B**): báo rõ "tạm khóa, thử lại sau X phút hoặc đặt lại mật khẩu" thay vì câu
chung "Email hoặc mật khẩu không đúng" như mục 3.2 cũ. Không lộ email có tồn tại vì email không có tài khoản cũng bị khóa
y hệt. Lý do: người dùng là học sinh/sinh viên, hay dùng chung máy ở lớp; bị khóa mà không biết thì bối rối và đi xin hỗ
trợ, còn biết trạng thái khóa không giúp kẻ tấn công đoán nhanh hơn. Mục 3.2 của `auth.md` phải sửa theo.

## 4. Thiết kế

### 4.1 Hành vi có sẵn của Better Auth 1.7.29 (đã đọc mã nguồn)

- `/sign-in/email`: email không có tài khoản hoặc không có mật khẩu → vẫn `password.hash` một lần rồi trả 401
  `INVALID_EMAIL_OR_PASSWORD`; sai mật khẩu → 401 `INVALID_EMAIL_OR_PASSWORD`; đúng mật khẩu nhưng chưa xác minh → 403
  `EMAIL_NOT_VERIFIED`; đúng → 200 + session. Thời gian giữa "không có tài khoản" và "sai mật khẩu" vì vậy đã gần như nhau.
- Rate limit theo IP của Better Auth chạy trước hook; vượt thì 429 body `{ message }` (không có `code`), header
  `X-Retry-After`.
- Before hook ném lỗi thì endpoint và after hook **không** chạy. Endpoint ném `APIError` thì after hook **vẫn** chạy,
  `ctx.context.returned` là `APIError` đó.

### 4.2 Bộ đếm theo tài khoản (`backend/src/api/auth/signInThrottle.ts`)

Interface (tên do builder đặt, ý như sau):

```ts
interface SignInThrottle {
	/** Kiểm tra và giữ chỗ một lần thử. Bị chặn thì trả { blocked: "throttled" | "locked", retryAfter } và không giữ chỗ. */
	begin(email: string): { blocked: false } | { blocked: "throttled" | "locked"; retryAfter: number };
	/** Lần thử đã giữ chỗ kết thúc: "failure" (sai email/mật khẩu), "success" (đúng mật khẩu) hoặc "aborted" (lỗi khác). */
	end(email: string, outcome: "failure" | "success" | "aborted"): void;
	/** Xóa bộ đếm (đặt lại mật khẩu thành công). */
	clear(email: string): void;
}
```

Trạng thái mỗi email: `failures`, `lastFailureAt`, `lockedUntil`, `inFlight` (số lần thử đã giữ chỗ chưa kết thúc).
Khóa Map là email đã trim + lowercase. Đồng hồ inject được (`now`) như `createEmailLimiter` để test.

Quy tắc:

- Hết hạn: `lastFailureAt` cũ hơn 15 phút và không khóa → coi như `failures = 0`.
- `begin`:
  - `lockedUntil > now` → `locked`, `retryAfter = ceil((lockedUntil - now)/1000)`.
  - Gọi `n = failures + inFlight` (lần đang chạy bị tính như đã sai). Nếu `n ≥ 5`:
    - `inFlight > 0` → `throttled`, `retryAfter = 1`. Từ lần thử thứ 5 trở đi chỉ một lần thử chạy tại một thời điểm,
      nên một loạt request song song trên email mới lọt tối đa **5** lần (Claude chốt).
    - `inFlight = 0` (khi đó `failures ≥ 5`, có `lastFailureAt`) và `now < lastFailureAt + 2^(failures-5) giây` →
      `throttled`, `retryAfter` là số giây còn lại (làm tròn lên).
  - Còn lại: `inFlight++`, cho qua.
- `end`:
  - `failure`: `inFlight--`, `failures++`, `lastFailureAt = now`; nếu `failures ≥ 10` → `lockedUntil = now + 15 phút`,
    `failures = 0`.
  - `success`: xóa hẳn trạng thái của email.
  - `aborted`: `inFlight--` (không tính là sai).
- `clear`: xóa hẳn trạng thái.
- Dọn dẹp: xóa entry không khóa, `inFlight = 0` và `lastFailureAt` cũ hơn 15 phút, cùng entry đã hết khóa. Không quét cả
  Map mỗi request như `createEmailLimiter` nếu Map lớn; builder chọn cách (quét theo chu kỳ hoặc quét giới hạn).
- Trần số entry (chống phình): ví dụ 100 000; đầy thì bỏ entry cũ nhất **không khóa**. Con số do builder chốt.

Sau khi hết khóa 15 phút, `failures` bắt đầu lại từ 0: kẻ tấn công được ~10 lần đoán mỗi ~31 phút cho một email.

### 4.3 Gắn vào Better Auth (`hooks.ts`)

- **Before hook, `POST /sign-in/email`:** chỉ xét khi `email` là chuỗi có thể là email (≤ 254 ký tự, có `@`), cùng quy
  tắc với `beforeRequestReset`; chuỗi khác để Better Auth trả 400 (không giữ chỗ). Gọi `begin`:
  - Bị chặn → ném `APIError("TOO_MANY_REQUESTS", { code, message, retryAfter })` với `code` là `SIGN_IN_THROTTLED` hoặc
    `ACCOUNT_LOCKED`; đặt thêm header `Retry-After` (giây). Không băm mật khẩu, không truy vấn DB.
  - Cho qua → ghi nhớ email đã chuẩn hóa theo request (WeakMap khóa `ctx.context`, như `pendingReplaces`).
- **After hook, `/sign-in/email`:** lấy email đã ghi nhớ (không có thì bỏ qua), rồi:
  - `returned` là `APIError` có `body.code === "INVALID_EMAIL_OR_PASSWORD"` → `end(failure)`.
  - `returned` không phải lỗi (đăng nhập thành công) hoặc `APIError` mã `EMAIL_NOT_VERIFIED` (đúng mật khẩu) →
    `end(success)`.
  - Mọi trường hợp khác (400 dữ liệu sai, lỗi origin…) → `end(aborted)`.
- Endpoint ném lỗi không phải `APIError` (lỗi DB…) thì after hook không chạy → `inFlight` không giảm. Builder phải xử lý
  (ví dụ `inFlight` lưu kèm mốc thời gian và tự hết sau 30 giây, hoặc bọc bằng `try/finally` ở tầng khác) để entry không
  kẹt vĩnh viễn.
- `signUpAfterHook` hiện thoát sớm khi path khác `/sign-up/email`; sau thay đổi, after hook phân nhánh theo path như
  `authBeforeHook`.
- **Mở khóa:** `onPasswordReset` (`resetPassword.ts`) gọi `clear(user.email)`.

Giữ nguyên rate limit IP `/sign-in/email` 20 request/phút (lớp trước, chặn trước khi tới hook).

### 4.4 Thời gian phản hồi tối thiểu (đăng ký, quên mật khẩu)

Middleware Express trong `server.ts`, đặt trước `toNodeHandler(auth)`, chỉ cho `POST /api/v1/auth/request-password-reset`
và `POST /api/v1/auth/sign-up/email`: ghi thời điểm bắt đầu, hoãn việc gửi phản hồi tới khi đủ ngưỡng tối thiểu (bọc
`res.end`/`writeHead`, hoặc cách khác builder chọn). Áp cho mọi phản hồi của hai đường này, kể cả lỗi và 429, để không có
nhánh nào nhanh hơn.

- Ngưỡng: builder đo thời gian các nhánh ở local (có HIBP bật cho đăng ký), đặt ngưỡng ≥ p95 của nhánh chậm nhất, làm tròn
  lên. Gợi ý ban đầu: 300 ms cho `/request-password-reset`, 1 000 ms cho `/sign-up/email`. Ghi số đo vào `auth.md`.
- Nhánh vượt ngưỡng (HIBP chậm, timeout 2s) thì trả ngay khi xong; chênh lệch còn lại là nhiễu mạng, chấp nhận.
- Test đặt ngưỡng 0 (biến cấu hình hoặc tham số) để test không chậm.

`/sign-in/email` không cần: Better Auth đã băm giả cho email không có tài khoản (4.1).

### 4.5 Web (`web/src/features/sign-in`)

- `AuthApiError` (shared) thêm `retryAfter?: number`; `throwIfAuthError` chuyển tiếp trường này nếu có. Builder kiểm tra
  `error` của `authClient` có giữ trường thêm trong body không; không có thì đọc header `Retry-After`.
- `toSignInError`:
  - `code === "ACCOUNT_LOCKED"` → view mới `{ kind: "locked", minutes }` (`minutes = ceil(retryAfter / 60)`, tối thiểu 1).
    Form hiện `FormAlert` với câu khóa và link "Đặt lại mật khẩu" tới `/forgot-password`.
  - `code === "SIGN_IN_THROTTLED"` → message "Bạn nhập sai nhiều lần. Vui lòng chờ X giây rồi thử lại."
  - 429 khác (IP) → `RATE_LIMITED_MESSAGE` như cũ.
- Không cần đếm ngược trực tiếp; người dùng bấm lại sau.
- Tuân `docs/design/DESIGN.md`, dùng `FormAlert`, không hardcode màu. Câu thông báo đặt cạnh các câu lỗi khác của
  sign-in (`model/errors.ts`); nếu nơi khác cần thì chuyển vào `shared/lib`.

### 4.6 Tài liệu

- `auth.md` mục 3.1 (sơ đồ), 3.2 (bỏ "tài khoản bị khóa" khỏi danh sách dùng câu chung; ghi quyết định B và lý do), 3.3
  (ghi đã triển khai, chưa có CAPTCHA, lưu bộ nhớ), mục 7 phần việc để lại (thời gian phản hồi đã làm đều, kèm số đo).
- `tasks/auth.md`: AUTH-16 xong, ghi chỗ lệch (chưa CAPTCHA, bộ nhớ).
- Đánh đổi đã biết, giữ ghi chú ở mục 7: kẻ biết email nạn nhân vừa khóa được tài khoản vừa tiêu hết 3 lượt xin link/giờ.
  Khóa tự hết sau 15 phút nên nạn nhân không bị chặn vĩnh viễn; xem lại ở AUTH-12.

## 5. Kiểm thử

Backend (Vitest, như các test auth hiện có):

- Đơn vị `signInThrottle` với đồng hồ giả: 4 lần sai không chặn; lần 5 → chờ 1s, …, lần 9 → 16s; lần 10 → khóa 15 phút;
  hết khóa thì bắt đầu lại; sai cách nhau > 15 phút thì reset; `success`/`clear` xóa; `aborted` không đếm; trần entry.
- Song song: gọi `begin` 20 lần không `end` trên email mới → đúng 5 lần được qua, 15 lần `throttled`.
- Tích hợp `/sign-in/email`:
  - 10 lần sai liên tiếp (tiến đồng hồ qua thời gian chờ) → lần 11 với **đúng** mật khẩu bị 429 `ACCOUNT_LOCKED`, có
    `retryAfter` và `Retry-After`.
  - Email không có tài khoản cho cùng chuỗi status/mã lỗi như email có tài khoản.
  - Bị chặn thì không gọi `verifyPassword` (spy).
  - Đặt lại mật khẩu thành công → đăng nhập được ngay.
  - Đúng mật khẩu nhưng chưa xác minh → bộ đếm bị xóa.
  - Email khác hoa/thường, có khoảng trắng → cùng bộ đếm.
- Thời gian tối thiểu: với ngưỡng khác 0, phản hồi của cả hai nhánh (có/không tài khoản) ≥ ngưỡng.

Web (Vitest + Testing Library):

- `toSignInError` cho `ACCOUNT_LOCKED`, `SIGN_IN_THROTTLED`, 429 không mã.
- Form hiện câu khóa với số phút và link `/forgot-password`.

## 6. Việc để lại cho builder

- Tên file/hàm, cấu trúc dữ liệu trong Map, cách dọn dẹp và trần số entry.
- Cách xử lý `inFlight` khi endpoint ném lỗi không phải `APIError` (4.3).
- Cơ chế hoãn phản hồi ở 4.4 và ngưỡng cụ thể sau khi đo.
- Cách đưa `retryAfter` tới web (body hay header).
