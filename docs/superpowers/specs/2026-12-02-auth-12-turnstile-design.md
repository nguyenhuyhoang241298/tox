# AUTH-12: CAPTCHA Cloudflare Turnstile

| Thuộc tính | Giá trị |
| --- | --- |
| Task | [AUTH-12](../../tasks/auth.md) |
| Thiết kế gốc | [architecture/auth.md mục 6.2](../../architecture/auth.md#62-captcha-cloudflare-turnstile) |
| Trạng thái | Đã duyệt |

## Mục đích

Chặn bot ở ba endpoint dễ bị lạm dụng: tạo tài khoản rác (`/sign-up/email`), dò mật khẩu hàng loạt
(`/sign-in/email`), và spam thư hoặc đốt hết 3 lượt xin link/giờ của nạn nhân
(`/request-password-reset`). Đây là phần còn thiếu mà AUTH-13, 15, 16, 17 đều ghi lại.

## Mục tiêu / không làm / thất bại nếu

- **Mục tiêu:** cả ba endpoint bắt buộc có token Turnstile hợp lệ, kiểm tra ở server, fail-closed.
  Người dùng thật thường không thấy gì (chỉ hiện ô tick khi Cloudflare nghi ngờ).
- **Không làm:** CSP đầy đủ (chưa có CSP nào, thuộc AUTH-51; chỉ ghi lại các directive cần);
  chỉ bắt CAPTCHA từ lần đăng nhập sai thứ 5 (đã chọn bắt mọi lần); đổi ngưỡng rate limit.
- **Thất bại nếu:** test phụ thuộc mạng ra Cloudflare; double click gửi hai request; lỗi CAPTCHA
  hiện câu tiếng Anh của Better Auth; token cũ bị gửi lại sau một lần gửi lỗi.

## Cách tiếp cận

| Cách | Đánh đổi | Chọn |
| --- | --- | --- |
| Server: plugin `captcha` của Better Auth | Có sẵn, mặc định đúng 3 endpoint, timeout 10 s fail-closed, kiểm tra `hostname` | **Chọn** |
| Server: tự viết "chỉ bắt từ lần sai thứ 5" khi đăng nhập | Ít làm phiền hơn, nhưng phải tự viết và test thêm nhánh | Không (người dùng chọn bắt mọi lần) |
| Web A: widget chạy ngay khi mở trang, `appearance: 'interaction-only'`, tự làm mới token hết hạn, reset sau mỗi lần gửi | Đơn giản, dễ test; nếu bấm gửi ngay khi vừa mở trang thì chờ ~1 s | **Chọn** |
| Web B: chỉ lấy token khi bấm gửi (`execution: 'execute'`) | Token luôn mới, nhưng luồng bất đồng bộ phức tạp, dễ kẹt khi cần tick | Không |

## Thiết kế

### Backend

- Thêm `captcha({ provider: "cloudflare-turnstile", secretKey: env.TURNSTILE_SECRET_KEY, allowedHostnames })`
  vào `plugins` trong `backend/src/api/auth/auth.ts`, dùng `endpoints` mặc định.
- `allowedHostnames`: chỉ đặt ở production, bằng hostname của `CORS_ORIGIN` (`tox.io.vn`). Key test
  của Cloudflare không trả hostname của TOX nên dev/test không kiểm tra hostname. *(Quyết định của Claude.)*
- `TURNSTILE_SECRET_KEY` trong `envConfig`: bắt buộc khi `NODE_ENV=production`; dev/test mặc định
  là secret test luôn pass `1x0000000000000000000000000000000AA`. Thêm vào `.env.template` và
  `deploy/backend.env.example`.
- Plugin chạy ở `onRequest`, trước before hook, nên CAPTCHA sai **không** bị tính là lần đăng nhập
  sai (không ảnh hưởng bộ đếm AUTH-16). Test phải khẳng định điều này.
- Phản hồi lỗi của plugin (giữ nguyên, web tự dịch): 400 `MISSING_CAPTCHA_RESPONSE`, 403
  `CAPTCHA_VERIFICATION_FAILED`, 500 `UNKNOWN_ERROR` (Cloudflare lỗi/hết giờ).
- Ngưỡng rate limit giữ nguyên, kể cả đăng ký 20/giờ/IP: lớp học dùng chung IP vẫn cần chỗ, còn
  việc chặn bot giờ do Turnstile lo. *(Quyết định của Claude; sửa câu "siết lại khi có Turnstile" trong tài liệu.)*

### Web

- Cài `@marsidev/react-turnstile`. Biến `VITE_TURNSTILE_SITE_KEY` trong `shared/config/env.ts`,
  mặc định site key test luôn pass `1x00000000000000000000AA`; thêm build arg vào `web/Dockerfile`
  và `.github/workflows/ci.yml`.
- Component dùng chung `CaptchaField` (`shared/ui`) + hook `useCaptcha` (`shared/lib`):
  - Trả về `token` (hoặc `null`), `reset()`, và trạng thái lỗi widget.
  - Widget `appearance: 'interaction-only'`, `refreshExpired: 'auto'`, `language: 'vi'`.
  - Widget báo lỗi (mạng chặn Cloudflare, hết giờ) thì hiện `FormAlert`: "Không tải được bước kiểm tra
    bảo mật. Kiểm tra kết nối rồi tải lại trang."
- Ba form `/register`, `/login`, `/forgot-password`:
  - Gửi token qua `fetchOptions: { headers: { 'x-captcha-response': token } }` trong mutation hiện có.
  - Nút gửi bị khóa khi `busy || !token`; lúc chưa có token, nhãn nút là "Đang kiểm tra bảo mật…".
  - Gọi `reset()` sau **mỗi** lần mutation xong (thành công hay lỗi) vì token chỉ dùng một lần.
- Thông điệp lỗi, thêm vào `toAuthErrorMessage` trong `shared/lib` để cả ba form dùng chung:
  - 400/403 CAPTCHA: "Không xác minh được bạn không phải robot. Vui lòng thử lại."
  - 500 `UNKNOWN_ERROR` trên các endpoint này: "Không kiểm tra bảo mật được lúc này. Vui lòng thử lại sau."
- Phải theo `docs/design/DESIGN.md` (token màu, `pnpm check:tokens`).

### Kiểm thử

- **Backend:** không gọi mạng thật. Stub `fetch` tới siteverify, trả giống key test (pass: `success: true`;
  fail: `success: false, error-codes: ["invalid-input-response"]`; lỗi mạng). Kiểm tra cho cả 3 endpoint:
  thiếu header → 400, fail → 403, Cloudflare lỗi → 500 (fail-closed), pass → đi tiếp như cũ.
  Hostname sai bị từ chối khi bật `allowedHostnames`. CAPTCHA sai không tăng bộ đếm đăng nhập sai.
  Helper test hiện có tự gắn header để các test cũ vẫn chạy.
- Một test tùy chọn gọi Cloudflare thật bằng secret luôn pass và luôn fail, chỉ chạy khi `TURNSTILE_LIVE=1`.
  *(Quyết định của Claude, để giữ tiêu chí "test với key test" mà CI không phụ thuộc mạng.)*
- **Web:** mock `@marsidev/react-turnstile`. Có test: nút bị khóa khi chưa có token; header được gửi;
  widget được reset sau thành công và sau lỗi; thông điệp lỗi CAPTCHA; hai lần `fireEvent.click` liền
  nhau chỉ gửi một request.

### Tài liệu

- `architecture/auth.md`: sơ đồ 3.1 bỏ ghi chú "captcha chưa làm"; bảng 3.3 đổi dòng "Bắt CAPTCHA từ
  lần sai thứ 5" thành "bắt mọi lần"; mục 6.2 thêm cách làm thực tế; mục 7 ghi đánh đổi "đốt lượt xin
  link" giờ tốn công hơn vì cần CAPTCHA; ghi các directive CSP cần cho AUTH-51 (`script-src` và
  `frame-src` cho `https://challenges.cloudflare.com`); thêm dòng lịch sử.
- `tasks/auth.md`: đánh dấu AUTH-12, gỡ "chưa có CAPTCHA" ở các task khác.
- `CLAUDE.md`: thêm `CaptchaField` / `useCaptcha` vào danh sách đã dùng chung.

## Để lại cho người làm

Chi tiết stub `fetch`; tên chính xác của hook/component; vị trí widget trong form (gợi ý: ngay trên nút
gửi); cách gom thông điệp lỗi CAPTCHA vào `toAuthErrorMessage` sao cho không trùng logic với `toSignInError`.
