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
| `GOOGLE_ENABLED` | `true` để hiện nút "Tiếp tục với Google" (không đặt thì ẩn). Xem mục [Đăng nhập Google](#đăng-nhập-google) |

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
# Cấp vai trò (student, editor, reviewer, admin) cho tài khoản đã xác minh email
docker compose run --rm backend node dist/cli/setUserRole.js <email> admin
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

## Passkey

Đăng nhập bằng passkey (AUTH-40 → 46) cần `PASSKEY_RP_ID`, **bắt buộc** ở production (thiếu thì backend không khởi động):

1. Đặt `PASSKEY_RP_ID=tox.io.vn` trong `/srv/tox/backend.env`, rồi `docker compose up -d backend`.
2. **Không bao giờ đổi sau khi chạy thật.** Passkey gắn với RP ID; đổi là mọi passkey đã tạo hết dùng được (người dùng vẫn vào bằng mật khẩu/Google và phải tạo lại).

**Phải đặt `PASSKEY_RP_ID=tox.io.vn` trong `/srv/tox/backend.env` trước khi merge thay đổi này.** Push lên `main` tự
deploy backend: thiếu biến thì container mới khởi động lỗi và khởi động lại liên tục (migration đã chạy xong trước đó),
API chết cho tới khi có người sửa `backend.env`.

Origin lấy từ `CORS_ORIGIN` (`https://tox.io.vn`), nên hai giá trị phải cùng domain.

## Đăng nhập Google

Không bắt buộc (AUTH-31). Chưa cấu hình thì backend tắt Google và web ẩn nút, các cách đăng nhập khác vẫn chạy.
Bật sau khi xong AUTH-30 ([docs/architecture/auth.md mục 4.2](../docs/architecture/auth.md#42-cấu-hình-google-cloud-console)):

1. Google Cloud Console → OAuth client loại **Web application**, redirect URI
   `https://tox.io.vn/api/v1/auth/callback/google`, consent screen ở chế độ **In production**.
2. `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` trong `/srv/tox/backend.env`, rồi `docker compose up -d backend`.
3. Biến repo `GOOGLE_ENABLED=true` (mục "Biến trên GitHub"), rồi build lại web (Run workflow).

Làm bước 2 trước bước 3: nút hiện mà backend chưa bật thì bấm vào báo "Không đăng nhập được bằng Google". Tắt Google:
xóa biến repo rồi build lại web, sau đó xóa hai dòng trong `backend.env`.

## Trợ lý AI

Chat AI gọi Anthropic API từ backend (AI-01).

**Làm trước khi merge nhánh này vào `main`:** thêm `ANTHROPIC_API_KEY` vào `/srv/tox/backend.env` trên VPS (bước 1
bên dưới). Push lên `main` tự động deploy; thiếu key thì backend không khởi động và toàn bộ API ngừng hoạt động.

1. Anthropic Console → API keys → tạo key riêng cho TOX, đặt vào `ANTHROPIC_API_KEY` trong `/srv/tox/backend.env`,
   rồi `docker compose up -d backend`. Thiếu key thì backend không khởi động.
2. **Đặt hạn mức chi tiêu hằng tháng trong Anthropic Console** (Settings → Limits, ví dụ $20/tháng). Code không có
   bộ đếm chi phí, hạn mức này là trần toàn hệ thống. Khi chạm hạn mức, học viên thấy "Trợ lý AI tạm thời chưa sẵn sàng"
   cho tới khi sang tháng hoặc nâng hạn mức.
3. Tùy chọn: `AI_CHAT_MODEL`, `AI_CHAT_RATE_LIMIT_PER_10_MIN`, `AI_CHAT_DAILY_LIMIT` (mặc định trong `backend.env.example`).

## Còn thiếu

- CSP (AUTH-51; khi thêm phải cho phép `https://challenges.cloudflare.com` ở `script-src` và `frame-src` cho Turnstile), backup DB định kỳ, giám sát.
