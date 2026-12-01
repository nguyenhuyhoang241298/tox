# Thiết kế: Gửi email thật (AUTH-08)

| Thuộc tính | Giá trị |
| --- | --- |
| Ngày | 01/12/2026 |
| Trạng thái | Đã duyệt |
| Thiết kế gốc | [docs/architecture/auth.md](../../architecture/auth.md) (mục 1 "Email", 2.4 biến môi trường) |
| Task | [docs/tasks/auth.md](../../tasks/auth.md): phần còn lại của AUTH-08; phần Mailpit của AUTH-02 |

## 1. Mục đích

Backend production hiện không khởi động được: `createMailer("production")` ném lỗi vì chưa có mailer thật, nên
`https://tox.io.vn/api/*` trả 502 và không ai đăng ký được. Đợt này thay `ConsoleMailer` bằng mailer gửi thật,
làm đủ AUTH-08 (người dùng chọn mức "đủ" thay vì "chỉ Resend, giữ text"):

- Production gửi qua **Resend** (HTTP API).
- Local gửi qua **SMTP tới Mailpit** để xem đúng thư người dùng nhận và bấm link thử trọn luồng.
- Thư có **template React Email** tiếng Việt, mỗi thư có bản HTML và bản text thuần.

## 2. Mục tiêu / ngoài phạm vi / điều không được xảy ra

**Mục tiêu**

- `ResendMailer` cho production, `SmtpMailer` cho local, `ConsoleMailer` giữ cho dev không chạy Mailpit và cho test.
- Hai thư hiện có (kích hoạt tài khoản, báo có người thử đăng ký) chuyển sang React Email, nội dung giữ như hiện tại.
- Mailpit chạy bằng Docker Compose ở local.
- Production thiếu cấu hình email thì từ chối khởi động với thông báo rõ biến nào thiếu.
- Tài liệu: biến môi trường, hướng dẫn deploy, task AUTH-08.

**Ngoài phạm vi**

- Thư mới (đặt lại mật khẩu, đổi mật khẩu, passkey): làm cùng AUTH-17/18/42, dùng lại khung template của đợt này.
- PostgreSQL local trong Docker Compose (phần còn lại của AUTH-02): dev vẫn dùng DB trên VPS qua SSH tunnel.
- Hàng đợi/gửi lại khi Resend lỗi, webhook bounce/complaint của Resend.
- Cấu hình DNS (SPF/DKIM/DMARC) cho `mail.tox.io.vn`: người dùng làm trên dashboard Resend; đợt này chỉ ghi lại trong
  tài liệu deploy cách kiểm tra.

**Không được xảy ra**

- Production chạy mà thư âm thầm không gửi (rơi về `ConsoleMailer` hoặc bỏ qua lỗi Resend).
- API key, nội dung thư (có link chứa token) xuất hiện trong log hay trong repo.
- Tên người dùng chèn HTML/link vào thư (tên do người đăng ký tự nhập, có thể là kẻ xấu đăng ký bằng email người khác).
- Gửi thư làm chậm hoặc làm hỏng request đăng ký (vẫn gửi nền như hiện nay).
- Test gọi Resend thật hoặc cần Mailpit đang chạy.

## 3. Ràng buộc

- Giữ cách gửi nền `sendInBackground`: không ném lỗi, log lỗi chỉ có `to` và `subject`.
- Backend build bằng `tsup`, test bằng `vitest`, TypeScript `strict`, lint bằng Biome. Hiện chưa có JSX trong backend.
- Image backend chạy Node 24 alpine, chỉ có dependency production.
- `MAIL_FROM` production: `TOX <no-reply@mail.tox.io.vn>`. API key Resend chỉ có quyền gửi (đã kiểm tra: gọi
  `GET /domains` trả `restricted_api_key`).
- Thư không dùng được CSS variable/Tailwind token của web; `DESIGN.md` áp cho `web/`, nhưng màu và font của thư lấy
  theo giá trị token sáng trong `DESIGN.md` để cùng nhận diện.

## 4. Các cách đã cân nhắc

### 4.1 Phạm vi

| Cách | Kết quả |
| --- | --- |
| A. Chỉ Resend, giữ thư text | Nửa ngày, production chạy lại sớm nhất |
| **B. Đủ AUTH-08** | **Chọn (người dùng).** Resend + Mailpit + React Email, 1–2 ngày |

### 4.2 Đường gửi thư

| Cách | Kết quả |
| --- | --- |
| **1. Resend API ở production, SMTP (nodemailer) tới Mailpit ở local** | **Chọn (người dùng).** Đúng thiết kế gốc; gọi qua 443 nên không lo VPS chặn cổng SMTP; local xem đúng thư HTML. Đổi lại: hai bản mailer, đường Resend chỉ chạy thật ở production nên test bằng mock. |
| 2. Một bản SMTP, production trỏ `smtp.resend.com` | Ít code nhất nhưng SMTP chậm hơn, báo lỗi kém, có thể bị nhà VPS chặn cổng; phải sửa thiết kế gốc |
| 3. Chỉ Resend, local xem thư bằng `email dev` | Không có hộp thư thật để thử trọn luồng đăng ký → bấm link |

## 5. Thiết kế

### 5.1 Chọn mailer

`createMailer` nhận cả object env (không chỉ `nodeEnv`) để chọn SMTP/console và dựng `ResendMailer`. (Quyết định của
người viết thiết kế.)

| `NODE_ENV` | Điều kiện | Mailer |
| --- | --- | --- |
| `production` | Bắt buộc có `RESEND_API_KEY`, `MAIL_FROM` (kiểm tra trong `envConfig`, thiếu thì không khởi động) | `ResendMailer` |
| `development` | Có `SMTP_URL` | `SmtpMailer` (Mailpit: `smtp://localhost:1025`) |
| `development` | Không có `SMTP_URL` | `ConsoleMailer` (như hiện nay) |
| `test` | Luôn | `ConsoleMailer` (test vẫn `vi.spyOn(mailer, "send")`) |

`MAIL_FROM` ở dev/test có giá trị mặc định `TOX <no-reply@localhost>`. Production không có mặc định.

### 5.2 Thư

`MailMessage` thêm trường `html` (bắt buộc): `{ to, subject, text, html }`. `text` vẫn là bản text thuần đầy đủ
(test hiện có đọc link trong `text`, giữ nguyên được).

Template đặt ở `backend/src/emails/` (không phải `api/auth/email/` như `auth.md` mục 9, vì layout dùng chung cho
mọi thư sau này; sửa `auth.md` cho khớp), mỗi thư một file `.tsx` dùng `@react-email/components`, cùng một layout chung
(logo chữ "TOX", nội dung, chân thư "Email tự động, vui lòng không trả lời"). Render bằng `@react-email/render` ra
HTML và text thuần. `api/auth/emails.ts` gọi các template này thay vì tự ghép chuỗi.

- Kích hoạt tài khoản: lời chào theo tên, nút "Kích hoạt tài khoản" trỏ link xác minh, đồng thời in link dạng chữ
  (cho trình đọc thư chặn nút), hiệu lực 24 giờ, câu "Nếu bạn không đăng ký TOX…".
- Báo có người thử đăng ký: giữ nội dung hiện tại.
- Tên người dùng chỉ được chèn như chữ (React tự escape). Không đưa tên vào `subject`.
- Màu: nền `#FAFAF7`, thẻ `#FFFFFF`, chữ `#0F172A`, phụ `#475569`, nút `#2563EB` chữ `#FFFFFF`; font
  `"Be Vietnam Pro", Arial, sans-serif` (không nhúng font web; máy người nhận không có thì dùng Arial).

### 5.3 ResendMailer

- Dùng SDK `resend`. SDK trả `{ data, error }` thay vì ném: có `error` thì ném lỗi để `sendInBackground` log.
- Gửi `from: MAIL_FROM, to, subject, html, text`.
- Không log nội dung thư. Khi lỗi, lỗi ném ra mang tên lỗi của Resend (ví dụ `validation_error`), không mang
  message; `sendInBackground` log thêm tên lỗi này cạnh `to` và `subject`. (Quyết định của người viết thiết kế.)

### 5.4 SmtpMailer

- `nodemailer` với `SMTP_URL`. Chỉ dùng ở development, nên không cần TLS hay xác thực.

### 5.5 Mailpit

File `backend/compose.dev.yaml` với một service `mailpit` (`axllent/mailpit`, pin phiên bản): SMTP `127.0.0.1:1025`,
giao diện `127.0.0.1:8025`. `.env.template` thêm `SMTP_URL="smtp://localhost:1025"` kèm hướng dẫn
`docker compose -f compose.dev.yaml up -d`. README backend thêm một đoạn ngắn.

### 5.6 Biến môi trường

| Biến | Ở đâu | Ghi chú |
| --- | --- | --- |
| `RESEND_API_KEY` | `/srv/tox/backend.env` | Bắt buộc ở production. Key chỉ quyền gửi. |
| `MAIL_FROM` | `/srv/tox/backend.env` | Bắt buộc ở production, `TOX <no-reply@mail.tox.io.vn>` |
| `SMTP_URL` | `backend/.env` local | Tùy chọn, chỉ đọc ở development |

Cập nhật: `envConfig.ts`, `.env.template`, `deploy/backend.env.example` (giá trị mẫu, không phải key thật),
`auth.md` mục 2.4.

### 5.7 Test

- `createMailer`: production thiếu biến thì không khởi động (kiểm tra ở `envSchema`); production đủ biến ra
  `ResendMailer`; development có/không `SMTP_URL`; test ra `ConsoleMailer`.
- `ResendMailer`: mock SDK; gửi đúng `from/to/subject/html/text`; `error` từ SDK thì ném; log lỗi không chứa nội dung thư.
- `SmtpMailer`: nodemailer với transport giả (`jsonTransport` hoặc mock), kiểm tra trường gửi đi.
- Template: thư kích hoạt có link trong cả `html` và `text`; tên chứa `<script>`/`<a href>` bị escape trong `html`.
- Test đăng ký/xác minh hiện có vẫn pass không sửa logic (chỉ có thể cần `await` nếu hàm dựng thư thành async).

### 5.8 Deploy

`deploy/README.md`: thêm 2 biến vào bước tạo `backend.env`, bỏ dòng "Backend chưa chạy được…" ở "Còn thiếu", thêm
cách kiểm tra domain `mail.tox.io.vn` đã xác minh (SPF, DKIM xanh trên dashboard Resend) và DMARC
(`_dmarc.mail.tox.io.vn`, bắt đầu `p=none`). Người dùng tự thêm biến vào VPS trước khi merge, vì key deploy chỉ chạy
được `deploy.sh`.

## 6. Việc để người làm tự quyết

- Cách viết layout/tách component template, chữ trong chân thư.
- Hàm dựng thư sync hay async (render React Email trả Promise); nếu async thì `sendInBackground` nhận Promise.
- Phiên bản pin cụ thể của `resend`, `nodemailer`, `@react-email/*`, `axllent/mailpit`.
- Cấu hình `tsconfig`/Biome cho `.tsx` trong backend.

## 7. Sau khi xong

- AUTH-08 đánh dấu `[x]`; AUTH-02 ghi "một phần: có Mailpit, chưa có PostgreSQL local".
- Người dùng tạo lại Resend API key (key cũ đã nằm trong lịch sử chat) và cập nhật `backend.env`.
