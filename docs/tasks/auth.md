# Tasks: Xác thực (đăng ký, đăng nhập, quên mật khẩu)

| Thuộc tính | Giá trị |
| --- | --- |
| Trạng thái | Xong phần cốt lõi (Phase 0–3); còn task nâng cấp làm sau |
| Thiết kế | [docs/architecture/auth.md](../architecture/auth.md) |
| Yêu cầu | CB-01, PF-05 ([spec](../spec/yeu-cau-ban-dau.md)) |
| Ước lượng | ~14–19 ngày công (1 dev fullstack) |

## Phạm vi

- Đăng nhập: email + mật khẩu, Google, passkey.
- Đăng ký: email + mật khẩu, CAPTCHA (Cloudflare Turnstile), xác minh email.
- Quên mật khẩu / đặt lại mật khẩu, đổi mật khẩu.
- Trang Bảo mật: passkey, tài khoản liên kết, phiên đăng nhập.

Ngoài phạm vi: 2FA bằng TOTP/SMS, đăng nhập Facebook/Apple, app mobile (khi cần thì bật plugin `bearer`/`jwt`).

Ký hiệu phần: **BE** backend, **FE** web, **Infra** hạ tầng/cấu hình, **Docs** tài liệu.

## Phase 0: Nền tảng (2–3 ngày)

- [x] **AUTH-02** (Infra) Docker Compose cho local: PostgreSQL + Mailpit.
  - Xong (nhánh feat/auth-40-passkey, [PR #18](https://github.com/nguyenhuyhoang241298/tox/pull/18)). Mailpit có từ nhánh feat/auth-mailer; thêm PostgreSQL 16 vào `backend/compose.dev.yaml` (127.0.0.1:5432, user/mật khẩu/DB `tox`, khớp `.env.template`) khi làm E2E của AUTH-46.
  - Xong khi: `docker compose up` chạy được DB và xem được email ở Mailpit.
- [x] **AUTH-03** (BE) Thêm Drizzle (`db/`, migration, script `db:migrate`), kết nối qua `DATABASE_URL`.
- [x] **AUTH-04** (BE) Cài `better-auth` (≥ 1.6.11, pin phiên bản), tạo `api/auth/auth.ts`, `basePath: "/api/v1/auth"`. Sinh schema Better Auth + bảng `auth_event`, chạy migration.
  - Xong (nhánh feat/auth-sign-up). Better Auth pin `1.7.29`. Bảng `auth_event` **chưa tạo**, dời sang AUTH-20 (làm cùng việc ghi event).
- [x] **AUTH-05** (BE) Sửa `server.ts`: mount `toNodeHandler(auth)` ở `/api/v1/auth/*splat` **trước** `express.json()`. Thêm biến môi trường mới vào `envConfig` và `.env.template` ([mục 2.4](../architecture/auth.md#24-biến-môi-trường-mới)).
  - Xong (nhánh feat/auth-sign-up).
  - Xong khi: `GET /api/v1/auth/ok` trả 200; test hiện có vẫn pass.
- [x] **AUTH-06** (BE) Middleware `requireSession` và `requireFreshSession`, có test.
  - Xong (nhánh claude/keen-albattani-89mldt). `backend/src/common/middleware/requireSession.ts`: 401 khi chưa đăng nhập, gắn `res.locals.session`; `requireFreshSession({ maxAgeSeconds = 600 })` trả 403 `SESSION_NOT_FRESH` khi phiên tạo từ 10 phút trở lên, ngưỡng riêng (không dựa `freshAge` của Better Auth, đang là 0). Hàm `isSessionFresh` (`api/auth/sessionFreshness.ts`) dùng chung với before hook; hook đã chặn `/unlink-account` khi phiên không fresh. Chưa route nào dùng middleware.
- [x] **AUTH-07** (FE) `shared/api/auth-client.ts`; thay Zustand store trong `entities/session` bằng `useSession()`; route guard cho trang cần đăng nhập; `/` vẫn chọn landing/home theo session.
  - Xong: auth client, `useSession()` (nhánh feat/auth-sign-up); route guard `RequireAuth` ở `web/src/app/require-auth.tsx` (nhánh feat/auth-sign-in), chưa trang nào dùng.
- [x] **AUTH-08** (BE) Module gửi email: interface `Mailer`, bản Resend (production) và SMTP/Mailpit (local), template React Email tiếng Việt có bản text thuần. Gửi bất đồng bộ, lỗi thì log.
  - Xong (nhánh feat/auth-mailer): `ResendMailer` (production, bắt buộc `RESEND_API_KEY`, `MAIL_FROM`), `SmtpMailer` tới Mailpit (local), `ConsoleMailer` (dev không có `SMTP_URL`, test). Template React Email ở `backend/src/emails/`, mỗi thư có HTML + text. Chưa có hàng đợi gửi lại khi Resend lỗi.

## Phase 1: Email + mật khẩu (4–5 ngày)

- [x] **AUTH-10** (BE) Băm mật khẩu Argon2id (`@node-rs/argon2`, m=19 MiB, t=2, p=1) qua `emailAndPassword.password.hash/verify`. Benchmark trên cấu hình server dự kiến, ghi kết quả vào thiết kế.
  - Xong (nhánh feat/auth-sign-up). Benchmark trên máy dev: băm TB 9,9 ms, verify TB 9,2 ms (10 lần); còn phải đo lại trên server khi deploy.
- [x] **AUTH-11** (BE) Chính sách mật khẩu: 12–128 ký tự (theo AUTH-01), blocklist (phổ biến, "tox", "toeic", trùng email), plugin `haveIBeenPwned`.
  - Xong (nhánh feat/auth-sign-up). HIBP do code của TOX gọi (timeout 2s, fail-open), không dùng plugin `haveIBeenPwned`.
- [x] **AUTH-12** (BE+FE) CAPTCHA Turnstile: plugin `captcha` cho sign-up, sign-in, request-password-reset; widget `@marsidev/react-turnstile`, reset widget sau mỗi lần gửi; CSP cho `challenges.cloudflare.com`.
  - Xong khi: có test với key test "luôn pass" và "luôn fail".
  - Xong (nhánh feat/auth-captcha). Plugin `captcha` nguyên bản, fail-closed; production kiểm tra hostname `tox.io.vn`. Web: `useCaptcha` + `CaptchaField` dùng chung, widget `interaction-only`, khóa nút tới khi có token, reset sau mỗi lần gửi. Test backend giả lập siteverify; test với key test thật của Cloudflare chạy khi `TURNSTILE_LIVE=1`. Lệch: bắt CAPTCHA **mọi lần** đăng nhập (không phải từ lần sai thứ 5); không siết rate limit đăng ký (giữ 20/giờ/IP); CSP để AUTH-51 (chưa có CSP nào, đã ghi directive cần). Deploy cần biến repo `TURNSTILE_SITE_KEY` và `TURNSTILE_SECRET_KEY` trên VPS ([deploy/README.md](../../deploy/README.md#captcha-cloudflare-turnstile)). Chi tiết: [architecture/auth.md mục 6.2](../architecture/auth.md#62-captcha-cloudflare-turnstile).
- [x] **AUTH-13** (BE+FE) Đăng ký: trang `/register` (tên, email, mật khẩu có hiện/ẩn, thanh đo độ mạnh `zxcvbn-ts`, `autocomplete="new-password"`). Luôn trả cùng thông điệp; email đã tồn tại thì gửi email báo cho chủ tài khoản.
  - Xong (nhánh feat/auth-sign-up). Rate limit đăng ký 20 request/giờ/IP (lớp học dùng chung IP); giữ nguyên sau AUTH-12 vì Turnstile lo chặn bot.
- [x] **AUTH-14** (BE+FE) Xác minh email: link hết hạn 24 giờ, dùng một lần; trang `/verify-email` có nút xác nhận (POST); gửi lại link có rate limit; `requireEmailVerification: true`.
  - Xong (nhánh feat/auth-sign-up). Lệch tiêu chí "dùng một lần": token là JWT không trạng thái của Better Auth (24 giờ), **không** dùng một lần, gửi lại không vô hiệu hóa link cũ (xem [auth.md mục 6.4](../architecture/auth.md#64-xác-minh-email)); trang `/verify-email` yêu cầu nhập lại mật khẩu (POST `/api/v1/auth/verify-email-with-password`).
- [x] **AUTH-15** (BE+FE) Đăng nhập: trang `/login`, thông báo lỗi chung, `autocomplete="username webauthn"` / `current-password`.
  - Xong (nhánh feat/auth-sign-in). Đúng mật khẩu nhưng chưa xác minh email: báo và có nút gửi lại link (không tự gửi). Rate limit `/sign-in/email` 20 request/phút/IP (thay mặc định 3/10 giây của Better Auth); khóa theo tài khoản làm ở AUTH-16. Nút đăng xuất ở home đã hiện lại. Link "Quên mật khẩu?" có từ AUTH-17.
- [x] **AUTH-16** (BE) Rate limit và khóa tạm: theo IP và theo tài khoản, ngưỡng ở [mục 3.3](../architecture/auth.md#33-rate-limit-và-khóa-tạm-thời); trả 429; mở khóa được bằng quên mật khẩu.
  - Xong. Khóa theo email đăng nhập: từ lần sai thứ 5 chờ 1, 2, 4, 8, 16 giây (429 `SIGN_IN_THROTTLED`), lần sai thứ 10 khóa 15 phút (429 `ACCOUNT_LOCKED`, có `Retry-After`); đặt lại mật khẩu hoặc đăng nhập đúng thì xóa bộ đếm. Trang `/login` báo rõ trạng thái chờ/khóa, kèm link `/forgot-password` (lệch mục 3.2 cũ: không dùng câu chung khi đang khóa). Làm đều thời gian phản hồi cho `/request-password-reset` (300 ms) và `/sign-up/email` (1000 ms), đây là giá trị khởi điểm, chưa đo trên server thật. Lệch/còn để lại: CAPTCHA bắt mọi lần đăng nhập thay vì từ lần sai thứ 5 (AUTH-12); bộ đếm trong bộ nhớ, restart/deploy thì về 0 (Redis ở AUTH-52); một loạt request song song trên một email lọt tối đa 5 lần đoán; đánh đổi "kẻ tấn công khóa tài khoản và dùng hết 3 lượt xin link/giờ" giữ nguyên, giảm nhẹ nhờ khóa tự hết sau 15 phút. Chi tiết: [architecture/auth.md mục 3.3](../architecture/auth.md#33-rate-limit-và-khóa-tạm-thời).
- [x] **AUTH-17** (BE+FE) Quên mật khẩu: trang `/forgot-password` và `/reset-password`; token 30 phút, dùng một lần; link dựng từ `BETTER_AUTH_URL`; `redirectTo` chỉ nhận đường dẫn nội bộ; thu hồi mọi session; email "mật khẩu đã thay đổi"; không tự đăng nhập.
  - Xong (nhánh feat/auth-forgot-password). Trang `/forgot-password` (GuestOnly) và `/reset-password` (không GuestOnly, báo thành công ngay trên trang). Lệch so với mô tả: link là `${CORS_ORIGIN}/reset-password#token=…` (không phải `BETTER_AUTH_URL`), bỏ `redirectTo`, giới hạn theo email vượt vẫn trả 200 (không gửi), `GET /reset-password/:token` bị chặn 404 trong before hook. Token lưu dạng băm, đặt lại xong thu hồi mọi session, xác minh email, gửi thư báo đã đổi. Còn để lại: thời gian phản hồi giữa email có/không có tài khoản đã làm đều ở AUTH-16, CAPTCHA đã có ở AUTH-12, thư "mật khẩu đã đổi" chưa có dòng liên hệ cho tới khi có trang `/contact`. Chi tiết: [architecture/auth.md mục 7](../architecture/auth.md#7-quên-mật-khẩu--đặt-lại-mật-khẩu).
- [x] **AUTH-18** (BE+FE) Đổi mật khẩu khi đang đăng nhập (cần mật khẩu hiện tại), thu hồi các session khác.
  - Xong (nhánh claude/friendly-archimedes-dwfh9y). Endpoint `/change-password` của Better Auth, siết bằng hook: chính sách mật khẩu như đăng ký, luôn thu hồi phiên khác (bỏ qua `revokeOtherSessions` của client), nhập sai mật khẩu hiện tại 5 lần/15 phút theo user thì 429 `CHANGE_PASSWORD_THROTTLED` (bộ đếm trong bộ nhớ, AUTH-52), thư báo đã đổi; rate limit IP 10/15 phút. Không dùng fresh session (đã cần mật khẩu hiện tại), không CAPTCHA. Web: khung ứng dụng có sidebar shadcn cho mọi trang sau đăng nhập (mobile mở dạng ngăn kéo; nút đăng xuất chuyển từ trang chủ vào sidebar), trang `/settings` (mục lấy từ `SETTINGS_SECTIONS`) và `/settings/security` với khối "Đổi mật khẩu". Trang Bảo mật là chỗ gắn AUTH-19, 33, 41. Chi tiết: [architecture/auth.md mục 7.4](../architecture/auth.md#74-đổi-mật-khẩu-khi-đang-đăng-nhập-auth-18-đã-triển-khai).
- [x] **AUTH-19** (BE+FE) Đăng xuất; danh sách phiên đăng nhập trong trang Bảo mật, thu hồi từng phiên hoặc tất cả.
  - Xong (nhánh claude/keen-albattani-89mldt). Dùng endpoint có sẵn của Better Auth (`/list-sessions`, `/revoke-session`, `/revoke-other-sessions`); đặt `session.freshAge: 0` để danh sách luôn xem được; rate limit thu hồi 30/phút/IP. Lệch: `/list-sessions` trả token trần của từng phiên cho trình duyệt (cookie có chữ ký, không bật plugin `bearer`, nên chấp nhận); "tất cả" là mọi phiên **khác**, phiên hiện tại đăng xuất bằng nút ở sidebar; không hộp thoại xác nhận. Web: khối "Phiên đăng nhập" (`features/sessions`): thiết bị đọc từ user agent, IP, lần hoạt động gần nhất, nhãn "Thiết bị này". Thời hạn phiên vẫn mặc định 7 ngày (thiết kế ghi 30 ngày, chưa đổi). Thiết kế: [specs/2026-12-03-phien-dang-nhap-design.md](../superpowers/specs/2026-12-03-phien-dang-nhap-design.md).

## Phase 2: Google (2–3 ngày)

- [x] **AUTH-30** (Infra) Google Cloud Console: consent screen, OAuth client Web, origins và redirect URIs cho local/staging/production, scope `openid email profile`, chuyển sang In production ([mục 4.2](../architecture/auth.md#42-cấu-hình-google-cloud-console)).
  - Xong (03/12/2026), người dùng tự cấu hình trên Google Cloud Console.
- [x] **AUTH-31** (BE+FE) Bật `socialProviders.google`; nút "Tiếp tục với Google" ở `/login` và `/register`; xử lý lỗi callback.
  - Xong (nhánh claude/elegant-volta-ru4ivg). Google chỉ bật khi có đủ `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (backend) và `VITE_GOOGLE_ENABLED=true` (web); chưa có thì ẩn nút, chưa thử với Google thật (chờ AUTH-30). `prompt: "select_account"`, token Google mã hóa khi lưu, không CAPTCHA, rate limit `/sign-in/social` 20/phút/IP. Lỗi callback về `/login?error=<mã>`, trang báo câu tiếng Việt rồi xóa mã khỏi URL (giữ `redirectTo`). Web: `features/google-sign-in` (`GoogleSignInButton` kèm dòng "hoặc", `toGoogleErrorMessage`). Thiết kế: [specs/2026-12-02-dang-nhap-google-design.md](../superpowers/specs/2026-12-02-dang-nhap-google-design.md).
- [x] **AUTH-32** (BE) Account linking an toàn: `trustedProviders: ["google"]`, `requireLocalEmailVerified: true`, chỉ tự liên kết với `@gmail.com` hoặc có `hd` (đã chốt ở AUTH-01).
  - Xong. Lệch: **không** đặt `trustedProviders` (Better Auth sẽ bỏ qua `email_verified` khi tự gộp); quy tắc `email_verified` + `@gmail.com`/`hd` nằm ở `user.validateUserInfo` (`googleLinking.ts`), liên kết thủ công (AUTH-33) không bị quy tắc này chặn. Tạo tài khoản mới từ Google khi `email_verified` không phải `true` bị từ chối. Test luồng callback đầy đủ (mock server) để AUTH-34. Chi tiết: [architecture/auth.md mục 4.3](../architecture/auth.md#43-liên-kết-tài-khoản-account-linking).
- [x] **AUTH-33** (FE) Trang Bảo mật: liên kết/hủy liên kết Google (cần fresh session, không cho hủy phương thức cuối cùng).
  - Xong (nhánh claude/amazing-dijkstra-kbjwn5). Khối "Tài khoản liên kết" (`features/linked-accounts`) dùng `/list-accounts`, `/link-social`, `/unlink-account` của Better Auth. Phiên quá 10 phút: 403 `SESSION_NOT_FRESH`, web mời đăng nhập lại (đăng xuất rồi `/login?redirectTo=/settings/security`). Lệch/thêm: before hook chặn cả `/link-social` (Better Auth không kiểm tra), không cho hủy tài khoản `credential` (400 `CANNOT_UNLINK_PASSWORD`), không cho liên kết thẳng bằng `idToken` (400 `ID_TOKEN_LINK_DISABLED`, đường này không có thư báo), thư báo khi liên kết thủ công và khi hủy liên kết, rate limit 10/phút/IP. Liên kết thủ công chỉ nhận email Google trùng email TOX. Chưa test luồng callback liên kết đầy đủ (để AUTH-34) và chưa thử với Google thật. Thiết kế: [specs/2026-12-03-lien-ket-google-design.md](../superpowers/specs/2026-12-03-lien-ket-google-design.md).

## Phase 3: Passkey (3–4 ngày)

- [x] **AUTH-40** (BE) Cài `@better-auth/passkey` (rpID từ `PASSKEY_RP_ID`, rpName "TOX", origin từ cấu hình), migration bảng `passkey`.
  - Xong (nhánh feat/auth-40-passkey, [PR #18](https://github.com/nguyenhuyhoang241298/tox/pull/18)). Lệch so với mô tả: SimpleWebAuthn là v13 (thiết kế ghi v14); `PASSKEY_RP_ID` production là `tox.io.vn` (thiết kế ghi tox.vn), bắt buộc ở production, nơi khác mặc định hostname `CORS_ORIGIN`, đổi là mất hết passkey. `residentKey: "required"`, `userVerification: "preferred"`. Fresh session 10 phút do before hook của TOX chặn `generate-register-options`, `verify-registration`, `delete-passkey` (kiểm tra của plugin tắt vì `freshAge: 0`); đổi tên không cần fresh; `createSession: true` bị 400 `CREATE_SESSION_DISABLED`; tên passkey cắt khoảng trắng, 1–50 ký tự, không ký tự điều khiển (400 `INVALID_PASSKEY_NAME`). Thêm cột `last_used_at` qua plugin nhỏ `passkeyUsage` (ghi sau đăng nhập passkey thành công). Rate limit theo IP: generate-authenticate-options 60/phút, verify-authentication 20/phút, đăng ký (options/verify) 10/phút, đổi tên/xóa 30/phút. Build: tắt `dts` của tsup (không ai dùng `.d.ts`, plugin gây TS2742); `backend/.pnpmfile.cjs` ghim zod 4.6.7 cho better-call (Dockerfile có chép). Thiết kế: [specs/2026-12-03-passkey-design.md](../superpowers/specs/2026-12-03-passkey-design.md).
- [x] **AUTH-41** (FE) Trang Bảo mật: thêm passkey (đặt tên), danh sách (tên, ngày tạo, lần dùng cuối), đổi tên, xóa (fresh session). Ẩn tính năng nếu trình duyệt không hỗ trợ WebAuthn.
  - Xong. Khối "Passkey" (`features/passkeys`, `PasskeysCard`) ở `/settings/security`: thêm (đặt tên), danh sách (tên, ngày tạo, lần dùng cuối), đổi tên, xóa; ẩn khi trình duyệt không hỗ trợ WebAuthn. Phiên quá 10 phút thì mời đăng nhập lại (`ReauthAction`). Không hộp thoại xác nhận khi xóa. Xóa passkey không bao giờ gỡ phương thức đăng nhập cuối (passkey chỉ có cùng mật khẩu/Google). Đưa ra `shared`: `describeUserAgent`, `isSessionNotFresh`, `ReauthAction` và các helper thông báo.
- [x] **AUTH-42** (BE) Email thông báo khi thêm passkey; ghi `auth_event`.
  - Xong. Thư báo khi thêm passkey (tên, giờ `Asia/Ho_Chi_Minh`, IP nếu có). Lệch: thêm thư báo khi **xóa** passkey (ngoài mô tả); **chưa ghi `auth_event`** (bảng chưa có, để AUTH-20).
- [x] **AUTH-43** (FE) `/login`: nút "Đăng nhập bằng passkey" và conditional UI (`autoFill: true` khi `isConditionalMediationAvailable()`).
  - Xong. `PasskeySignInButton` (`features/passkey-sign-in`) ở `/login`, kèm conditional UI (autofill, im lặng khi lỗi). Không CAPTCHA; không đặt lại bộ đếm sai mật khẩu. Sửa kèm: `GuestOnly` không còn gỡ trang `/login` khi session tải lại.
- [x] **AUTH-44** (FE) Gợi ý tạo passkey sau khi đăng nhập bằng mật khẩu hoặc Google (có nút "Để sau", không hỏi lại liên tục).
  - Xong. `PasskeyNudge`: hiện sau đăng nhập khi phiên < 10 phút, chưa có passkey, có platform authenticator, không ở `/settings/security`; "Để sau" lưu `localStorage` theo user 30 ngày. Phiên hết fresh (đủ 10 phút) thì lời mời tự ẩn ngay cả khi không chuyển trang. Tạo xong thì thay các nút bằng câu "Đã tạo passkey. Lần sau bạn có thể đăng nhập bằng passkey.", ẩn sau 5 giây hoặc khi chuyển trang.
- [x] **AUTH-45** (BE+FE) Khôi phục khi mất passkey: tài khoản chỉ có passkey/Google vẫn dùng được quên mật khẩu để đặt mật khẩu lần đầu.
  - Xong. Có test chứng minh người chỉ có Google đặt được mật khẩu đầu tiên qua quên mật khẩu; sửa lời thư thành "đặt mật khẩu" và "tài khoản của bạn không thay đổi".
- [x] **AUTH-46** (FE) E2E Playwright + virtual authenticator: tạo, đăng nhập (nút và autofill), xóa passkey.
  - Xong. Playwright 1.63 + CDP virtual authenticator, 5 kịch bản, `pnpm e2e` trong `web/`; seed `E2E_SEED=1 pnpm e2e:seed` (từ chối nếu thiếu cờ hoặc ở production). Job CI `e2e` (postgres:16) chặn deploy. Lệch: kịch bản autofill chỉ kiểm tra mở `/login` là đăng nhập bằng autofill (headless không có dropdown để bấm).

## Nâng cấp hệ thống (làm sau)

Phần cốt lõi (Phase 0–3) đã xong và đang chạy. Các task dưới đây chưa làm (hoặc làm dở), không chặn việc dùng
tính năng xác thực, nên tạm gom về đây để làm sau khi cần nâng cấp hệ thống. Giữ nguyên mã task để các tài liệu
khác vẫn trỏ đúng. Dòng con "(Phase … cũ)" ghi task từng thuộc phase nào.

### Chốt thiết kế và kiểm thử

- [~] **AUTH-01** (Docs) Chốt các câu hỏi ở [mục 12 của thiết kế](../architecture/auth.md#12-câu-hỏi-cần-chốt). Cập nhật PF-05 trong spec và dòng "Xác thực" trong [v1](../architecture/v1.md).
  - Xong khi: thiết kế chuyển trạng thái `Đã chốt`.
  - Một phần (02/12/2026): đã chốt Better Auth + session cookie (đã sửa PF-05 và v1), proxy cùng origin, liên kết Google phương án chặt. Mật khẩu tối thiểu chốt 12; Argon2id giữ tham số hiện tại; không cho làm bài trước khi xác minh email; One Tap để sau (AUTH-50). Còn: đo Argon2id trên VPS (p95 băm < 250 ms thì giữ nguyên, xem mục 12 của thiết kế), xong thì chuyển thiết kế sang `Đã chốt`.
  - (Phase 0 cũ) Việc còn lại chỉ đo được trên VPS, không chặn tính năng.
- [ ] **AUTH-20** (BE) Ghi `auth_event` cho đăng nhập (thành công/thất bại), đăng ký, khóa tạm, yêu cầu reset, đổi mật khẩu. Kiểm tra log không chứa mật khẩu/token/cookie.
  - (Phase 1 cũ) Bảng `auth_event` chưa tạo; các tính năng đã làm (đăng nhập, khóa tạm, đổi mật khẩu, passkey, …) đều để phần ghi event cho task này.
- [ ] **AUTH-21** (BE) Integration test Phase 1 ([mục 11](../architecture/auth.md#11-chiến-lược-kiểm-thử)): luồng đầy đủ, thông điệp giống nhau khi email tồn tại/không tồn tại, 429, token hết hạn/dùng lại, reset thu hồi session.
  - (Phase 1 cũ) Mỗi tính năng đã có test riêng; còn thiếu bộ integration test chạy cả luồng.
- [ ] **AUTH-34** (BE) Test với `oauth2-mock-server`: `state` sai, `aud` sai, `email_verified=false`, liên kết khi email TOX chưa xác minh bị từ chối.
  - (Phase 2 cũ) Hiện chỉ có test đơn vị cho hàm kiểm tra và test giao diện.

### Hoàn thiện production (Phase 4 cũ)

- [ ] **AUTH-50** (FE+BE) Tùy chọn, làm khi đã có CSP (AUTH-51) và đăng nhập Google chiếm phần đáng kể (AUTH-01): Google One Tap (plugin `one-tap`, CSP cho `accounts.google.com/gsi/`).
- [ ] **AUTH-51** (Infra) Production: reverse proxy hoặc subdomain cùng site, HTTPS + HSTS, CSP, SPF/DKIM/DMARC cho domain gửi email.
  - Đã có (30/11/2026, [deploy/README.md](../../deploy/README.md)): Caddy + Let's Encrypt, `tox.io.vn/api/*` → backend (cùng origin), HSTS. Còn CSP và SPF/DKIM/DMARC.
- [ ] **AUTH-52** (BE) Rate limit chuyển sang Redis khi chạy từ 2 instance (có thể hoãn tới v2).
- [ ] **AUTH-53** (BE) Theo dõi: số lần đăng nhập thất bại theo giờ, cảnh báo khi tăng đột biến (credential stuffing).
- [ ] **AUTH-54** (Infra) OWASP ZAP baseline trong CI hoặc chạy tay trước khi lên production; `pnpm audit`.
- [ ] **AUTH-55** (Docs) Review theo [checklist bảo mật](../architecture/auth.md#10-checklist-review-bảo-mật), đánh dấu từng mục.
- [ ] **AUTH-56** (Docs) Runbook: xoay vòng secret, xử lý khi Turnstile/Resend/HIBP lỗi, hỗ trợ người dùng bị khóa hoặc mất quyền truy cập email.
- [ ] **AUTH-57** (Docs) Cập nhật [overview.md](../architecture/overview.md) theo cấu trúc code mới.

## Thứ tự phụ thuộc

```mermaid
flowchart LR
    P0[Phase 0<br/>nền tảng] --> P1[Phase 1<br/>email + mật khẩu]
    P1 --> P2[Phase 2<br/>Google]
    P1 --> P3[Phase 3<br/>passkey]
    P2 --> U[Nâng cấp<br/>làm sau]
    P3 --> U
```

Phase 2 và 3 làm song song được. AUTH-32 (linking) phụ thuộc AUTH-14 (xác minh email).

## Lịch sử thay đổi

| Ngày | Thay đổi |
| --- | --- |
| 22/11/2026 | Tạo danh sách task ban đầu |
| 30/11/2026 | Xong AUTH-04, 05, 10, 11, 13, 14; AUTH-07 và 08 làm một phần; trạng thái chuyển sang Đang làm |
| 30/11/2026 | Ghi rõ: AUTH-04 dời bảng `auth_event` sang AUTH-20; AUTH-14 token không dùng một lần |
| 01/12/2026 | Xong AUTH-08 (Resend, Mailpit, React Email); AUTH-02 làm một phần (Mailpit) |
| 01/12/2026 | Xong AUTH-15 (đăng nhập) và AUTH-07 (route guard) |
| 01/12/2026 | Xong AUTH-17 (quên mật khẩu, đặt lại mật khẩu) |
| 02/12/2026 | Xong AUTH-16 (khóa tạm theo email); lệch: chưa CAPTCHA (AUTH-12), bộ đếm trong bộ nhớ (AUTH-52) |
| 02/12/2026 | Xong AUTH-12 (CAPTCHA Turnstile); lệch: bắt mọi lần đăng nhập, không siết rate limit đăng ký, CSP để AUTH-51 |
| 02/12/2026 | Xong AUTH-18 (đổi mật khẩu); thêm khung sidebar và trang Cài đặt; lệch: không fresh session, giới hạn nhập sai theo user 5 lần/15 phút |
| 02/12/2026 | Xong AUTH-31, 32 (đăng nhập Google, liên kết an toàn); lệch: không dùng `trustedProviders`, quy tắc gộp ở `validateUserInfo`; chưa thử Google thật (AUTH-30) |
| 03/12/2026 | Xong AUTH-30 (cấu hình Google Cloud Console) |
| 03/12/2026 | Xong AUTH-06 (middleware phiên) và AUTH-19 (phiên đăng nhập); lệch: `freshAge: 0` (bù bằng hook chặn `/unlink-account`), token phiên lộ ra JS qua `/list-sessions` |
| 03/12/2026 | Xong AUTH-33 (liên kết/hủy liên kết Google); thêm: `/link-social` cũng cần phiên fresh, chặn hủy mật khẩu, thư báo |
| 03/12/2026 | Xong AUTH-40 → 46 (Phase 3 passkey) và phần PostgreSQL của AUTH-02 (xong hẳn); lệch: SimpleWebAuthn v13, `PASSKEY_RP_ID=tox.io.vn`, thêm thư báo khi xóa, AUTH-42 chưa ghi `auth_event` (để AUTH-20), autofill E2E chỉ kiểm tra đăng nhập |
| 03/12/2026 | Gom các task chưa làm (AUTH-01 làm dở, AUTH-20, 21, 34, 50 → 57) vào mục "Nâng cấp hệ thống (làm sau)" ở cuối; bỏ Phase 4; giữ nguyên mã task |
