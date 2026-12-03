# Deploy TOX lên VPS

Một VPS (Ubuntu, Docker) chạy toàn bộ bằng Docker Compose ở `/srv/tox`:

```
Internet ──443/80──▶ caddy ──┬─ tox.io.vn/api/*  ─▶ backend:8080 ──▶ db:5432 (PostgreSQL)
  (Let's Encrypt tự động)    ├─ tox.io.vn/*      ─▶ web:80 (SPA tĩnh)
                             ├─ api.tox.io.vn    ─▶ backend:8080 (API trực tiếp, Swagger UI)
                             └─ www.tox.io.vn    ─▶ 301 về tox.io.vn
```

Web và API cùng origin `https://tox.io.vn` nên cookie phiên của Better Auth không bị chặn và không cần CORS
(xem `docs/architecture/auth.md`). PostgreSQL chỉ nghe ở `127.0.0.1:5432` của VPS.

## File trong repo

| File | Vai trò |
| --- | --- |
| `compose.yaml` | Các service `db`, `backend`, `web`, `caddy` và `migrate` (chạy một lần khi deploy) |
| `caddy/Caddyfile` | Caddy ở biên: HTTPS, HSTS, nén, định tuyến |
| `bin/deploy.sh` | Script deploy chạy trên VPS |
| `backend.env.example` | Mẫu `/srv/tox/backend.env` |
| `../backend/Dockerfile`, `../web/Dockerfile` | Image backend (Node alpine) và web (Vite build + Caddy phục vụ file tĩnh) |

## Luồng CI/CD (`.github/workflows/ci.yml`)

1. Job `changes` xem commit đổi gì (`web/`, `backend/`, `deploy/`). Chỉ sửa docs thì không chạy gì.
2. Phần nào đổi thì chạy kiểm tra (lint, test, build) của phần đó, song song với build Docker image (cache layer
   bằng GitHub Actions cache).
3. Push lên `main`: image được đẩy lên `ghcr.io/nguyenhuyhoang241298/tox-{web,backend}:sha-<commit>`, rồi job
   `deploy` SSH vào VPS gọi `deploy.sh <commit> <services>`.
4. `deploy.sh`: kiểm tra commit nằm trên `main`, lấy `compose.yaml`/`Caddyfile` của commit đó, kéo image mới,
   chạy migration (nếu backend đổi), `docker compose up --wait`, reload Caddy nếu Caddyfile đổi, xóa image cũ hơn 14 ngày.

Chạy tay toàn bộ: tab Actions → CI/CD → Run workflow (build và deploy lại cả web lẫn backend).

Không dùng self-hosted runner: repo public, runner trên VPS có thể bị PR từ fork lợi dụng để chạy code trên server.
Thay vào đó runner của GitHub build image, VPS chỉ nhận lệnh deploy qua một SSH key bị khóa vào `deploy.sh`.

### Secret trên GitHub

Settings → Secrets and variables → Actions (hoặc environment `production`):

| Secret | Giá trị |
| --- | --- |
| `DEPLOY_HOST` | `192.99.151.143` |
| `DEPLOY_USER` | `ubuntu` |
| `DEPLOY_SSH_KEY` | Private key ed25519 dành riêng cho deploy |
| `DEPLOY_KNOWN_HOSTS` | Kết quả `ssh-keyscan -t ed25519 192.99.151.143` |

Public key tương ứng nằm trong `~/.ssh/authorized_keys` của `ubuntu` trên VPS, dạng:

```
command="/srv/tox/bin/deploy.sh",restrict ssh-ed25519 AAAA... github-actions-deploy@tox
```

`restrict` tắt port forwarding, agent, pty; `command=` buộc mọi kết nối bằng key này chỉ chạy `deploy.sh`.

### Biến trên GitHub

Settings → Secrets and variables → Actions → tab Variables:

| Biến | Giá trị |
| --- | --- |
| `TURNSTILE_SITE_KEY` | Site key của widget Turnstile cho `tox.io.vn` (công khai, nhúng vào bundle web lúc build) |

## Thư mục trên VPS

```
/srv/tox/
├── compose.yaml        # deploy.sh chép từ repo mỗi lần deploy, đừng sửa tay
├── caddy/Caddyfile     # như trên
├── .env                # BACKEND_IMAGE, WEB_IMAGE đang chạy (deploy.sh cập nhật)
├── backend.env         # secret backend, chmod 600 (mẫu: backend.env.example)
├── bin/deploy.sh       # cài tay, KHÔNG tự cập nhật từ repo
├── secrets/            # mật khẩu PostgreSQL
├── db/init/            # script tạo user tox_owner, tox_app
└── backups/
```

Volume: `tox_pgdata` (dữ liệu DB), `tox_caddy_data` (chứng chỉ, tài khoản ACME; mất thì Caddy xin lại, dễ chạm
giới hạn của Let's Encrypt), `tox_caddy_config`.

## Cài lần đầu (đã làm ngày 30/11/2026)

```bash
# Trên máy dev
scp deploy/bin/deploy.sh tox-vps:/srv/tox/bin/deploy.sh   # sửa deploy.sh thì chép lại bằng lệnh này
# Trên VPS
sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
chmod 755 /srv/tox/bin/deploy.sh
# Tạo /srv/tox/backend.env theo backend.env.example (chmod 600)
# Thêm public key deploy vào ~/.ssh/authorized_keys như trên
```

DNS (A record về `192.99.151.143`): `tox.io.vn`, `api`, `files`; CNAME `www` → `tox.io.vn`.
`files.tox.io.vn` chưa có service, khi có thì thêm block vào `caddy/Caddyfile`.

## Vận hành

```bash
cd /srv/tox
docker compose ps
docker compose logs -f backend          # hoặc caddy, web, db
docker compose run --rm migrate         # chạy migration bằng image backend hiện tại
docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile

# Rollback về một commit cũ hơn trên main (image còn trong 14 ngày hoặc còn trên ghcr.io)
gh auth token | /srv/tox/bin/deploy.sh <commit-sha-40-ký-tự> backend,web
# Không có gh trên VPS: dùng một PAT có quyền read:packages thay cho `gh auth token`
```

## Email (Resend)

Backend gửi thư qua Resend từ domain `mail.tox.io.vn`. `/srv/tox/backend.env` phải có `RESEND_API_KEY` và
`MAIL_FROM` (đã thêm ngày 01/12/2026); thiếu một trong hai thì backend không khởi động và `/api/*` trả 502.

Kiểm tra domain gửi thư (làm một lần, và khi thư bắt đầu vào spam):

- Dashboard Resend → Domains → `mail.tox.io.vn`: SPF (MX + TXT ở `send.mail.tox.io.vn`) và DKIM
  (`resend._domainkey.mail.tox.io.vn`) đều Verified.
- DMARC: TXT `_dmarc.tox.io.vn` = `v=DMARC1; p=none;` (đã có ngày 01/12/2026, áp cho cả subdomain `mail.`); khi thư
  ổn định thì nâng lên `p=quarantine`.
- Kiểm tra nhanh: `dig +short TXT _dmarc.tox.io.vn`, `dig +short TXT resend._domainkey.mail.tox.io.vn`,
  `dig +short MX send.mail.tox.io.vn`.

Đổi key: tạo key mới (quyền Sending access) trên Resend, sửa `backend.env`, rồi `docker compose up -d backend`, sau
đó xóa key cũ trên Resend.

## CAPTCHA (Cloudflare Turnstile)

Đăng ký, đăng nhập và xin link đặt lại mật khẩu bắt buộc qua Turnstile (AUTH-12). Cần hai khóa của **cùng một
widget**:

1. Dashboard Cloudflare → Turnstile → Add widget: hostname `tox.io.vn`, mode **Managed**.
2. Site key → biến repo `TURNSTILE_SITE_KEY` (mục "Biến trên GitHub"), rồi build lại web (Run workflow).
3. Secret key → `TURNSTILE_SECRET_KEY` trong `/srv/tox/backend.env`, rồi `docker compose up -d backend`. Thiếu thì
   backend không khởi động.

**Phải đặt cả hai trước khi merge thay đổi này.** Push lên `main` mà chưa đặt `TURNSTILE_SITE_KEY` thì CI dừng ở bước
"Kiểm tra site key Turnstile" và không deploy web. (Nếu bằng cách nào đó build thiếu key, bundle dùng site key test của
Cloudflare; token của nó bị secret thật từ chối, nên mọi lượt đăng ký/đăng nhập bị 403.) Backend ở production chỉ nhận token phát cho
hostname của `CORS_ORIGIN` (`tox.io.vn`).

Cloudflare lỗi hoặc không kết nối được thì server từ chối (fail-closed, 500 `UNKNOWN_ERROR`): không ai đăng ký,
đăng nhập, xin link đặt lại được cho tới khi Cloudflare hoạt động lại.

Đổi secret: Turnstile → widget → Rotate secret key, sửa `backend.env`, `docker compose up -d backend`.

## Đăng nhập Google (Google Cloud Console, AUTH-30)

Làm tay một lần trên <https://console.cloud.google.com>, trước khi merge AUTH-31 (backend bật
`socialProviders.google`). Giao diện mới gom mọi thứ vào mục **Google Auth Platform** (menu ☰ → APIs & Services →
OAuth consent screen cũng dẫn tới đó). Thiết kế: [docs/architecture/auth.md mục 4](../docs/architecture/auth.md#4-đăng-nhập-bằng-google).

### Giá trị cần nhập

| Môi trường | Authorized JavaScript origins | Authorized redirect URIs |
| --- | --- | --- |
| Production | `https://tox.io.vn` | `https://tox.io.vn/api/v1/auth/callback/google` |
| Local | `http://localhost:5173` | `http://localhost:8080/api/v1/auth/callback/google` |
| Staging | Chưa có môi trường staging. Khi có, tạo client riêng theo bước 4 với domain của staging |

Redirect URI dựng từ `BETTER_AUTH_URL` + `/api/v1/auth/callback/google`, phải khớp **từng ký tự** (giao thức, cổng,
không có `/` ở cuối); sai một ký tự là Google báo `redirect_uri_mismatch`. Không dùng `api.tox.io.vn` hay
`www.tox.io.vn`: cookie phiên phải đặt trên `tox.io.vn`.

### Các bước

1. **Tạo project.** Thanh trên cùng → chọn project → New project. Tên `TOX`, Organization để "No organization"
   (hoặc tổ chức của bạn nếu có). Đợi tạo xong rồi chọn project `TOX` ở thanh trên cùng; mọi bước sau làm trong
   project này.
2. **Mở Google Auth Platform** (menu ☰ → Google Auth Platform, hoặc tìm "Google Auth Platform") → Get started:
   - App information: App name `TOX`, User support email: email của bạn (người dùng thấy email này khi bấm vào
     tên app).
   - Audience: **External** (mọi tài khoản Google đều đăng nhập được; Internal chỉ dành cho Google Workspace).
   - Contact information: email nhận thông báo từ Google về project.
   - Đồng ý chính sách dữ liệu người dùng → Create.
3. **Branding** (menu trái → Branding):
   - Application home page: `https://tox.io.vn`
   - Application privacy policy link: `https://tox.io.vn/privacy`
   - Application terms of service link: `https://tox.io.vn/terms`
   - Authorized domains → Add domain: `tox.io.vn`
   - App logo: **để trống**. Tải logo lên là app phải qua bước Google xác minh thương hiệu (vài ngày, cần chứng minh
     sở hữu domain qua Google Search Console và trang privacy có nội dung thật). Thêm logo sau ở AUTH-50 hoặc khi
     trang `/privacy` đã có nội dung.
   - Save.
4. **Tạo OAuth client** (menu trái → Clients → Create client). Tạo **hai client** để secret production không bao giờ
   nằm trên máy dev:

   | Trường | Client 1 | Client 2 |
   | --- | --- | --- |
   | Application type | Web application | Web application |
   | Name | `TOX Web (production)` | `TOX Web (local)` |
   | Authorized JavaScript origins | `https://tox.io.vn` | `http://localhost:5173` |
   | Authorized redirect URIs | `https://tox.io.vn/api/v1/auth/callback/google` | `http://localhost:8080/api/v1/auth/callback/google` |

   Bấm Create. Hộp thoại hiện **Client ID** và **Client secret**: bấm Download JSON hoặc chép ngay, vì Google chỉ cho
   xem secret lúc tạo (mất thì phải thêm secret mới, xem "Đổi secret"). Lưu vào trình quản lý mật khẩu, không gửi qua
   chat, không commit.

   Đổi origin/redirect URI có thể mất 5 phút tới vài giờ mới có hiệu lực.
5. **Data Access** (menu trái → Data Access → Add or remove scopes): chọn đúng ba scope `openid`,
   `.../auth/userinfo.email`, `.../auth/userinfo.profile` → Update → Save. Đây là scope không nhạy cảm nên không cần
   Google duyệt. **Không** thêm scope Gmail, Drive hay scope nào khác: thêm scope nhạy cảm là phải qua thẩm định của
   Google và màn hình đồng ý hiện cảnh báo "Google chưa xác minh ứng dụng này".
6. **Audience** (menu trái → Audience):
   - Trong lúc làm AUTH-31 (app đang ở **Testing**): Test users → Add users, thêm các tài khoản Google dùng để thử.
     Ở chế độ Testing chỉ test user đăng nhập được (tối đa 100).
   - Khi AUTH-31 đã chạy đúng ở production: Publishing status → **Publish app** → Confirm. Trạng thái chuyển thành
     **In production**. Vì chỉ dùng scope không nhạy cảm và không có logo nên không phải chờ Google duyệt; mọi tài
     khoản Google đăng nhập được ngay.
7. **Đặt khóa vào cấu hình:**
   - Production: thêm vào `/srv/tox/backend.env` (mẫu: `backend.env.example`) rồi `docker compose up -d backend`:
     ```
     GOOGLE_CLIENT_ID=<client-id-cua-TOX-Web-production>.apps.googleusercontent.com
     GOOGLE_CLIENT_SECRET=<secret-cua-TOX-Web-production>
     ```
   - Local: hai biến trên lấy từ client `TOX Web (local)`, đặt trong `backend/.env`.
   - Client ID không phải bí mật (nằm trong URL chuyển hướng), nhưng client secret là bí mật như mật khẩu DB.

### Kiểm tra (sau khi AUTH-31 deploy)

- Mở `https://tox.io.vn/login` → "Tiếp tục với Google": màn hình Google ghi "đăng nhập vào **tox.io.vn**" hoặc
  "**TOX**", chỉ xin tên, email, ảnh đại diện. Đăng nhập xong quay về TOX và đã có phiên.
- Thử bằng một tài khoản Google **không** nằm trong Test users: được thì app đã In production; bị
  `403 access_denied` thì app vẫn đang Testing (quay lại bước 6).
- Lỗi `redirect_uri_mismatch`: trang lỗi của Google ghi redirect URI mà backend gửi lên; so với bảng trên và với
  `BETTER_AUTH_URL` trong `compose.yaml`.
- Lỗi `invalid_client`: sai Client ID/secret, hoặc dán client local vào production.

### Đổi secret

Clients → `TOX Web (production)` → Add secret → chép secret mới → sửa `GOOGLE_CLIENT_SECRET` trong `backend.env` →
`docker compose up -d backend` → thử đăng nhập Google → quay lại client đó, Disable rồi Delete secret cũ. Làm ngay
nếu nghi secret bị lộ.

## Còn thiếu

- CSP (AUTH-51; khi thêm phải cho phép `https://challenges.cloudflare.com` ở `script-src` và `frame-src` cho Turnstile), backup DB định kỳ, giám sát.
