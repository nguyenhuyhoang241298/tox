#!/usr/bin/env bash
# Deploy TOX trên VPS. Cài ở /srv/tox/bin/deploy.sh (xem deploy/README.md).
#
# GitHub Actions gọi qua SSH bằng một key chỉ được chạy script này
# (authorized_keys: command="/srv/tox/bin/deploy.sh",restrict ssh-ed25519 ...):
#   echo "$GITHUB_TOKEN" | ssh tox-deploy "<commit-sha> <services>"
# Chạy tay trên VPS (ví dụ rollback về commit cũ hơn trên main):
#   gh auth token | /srv/tox/bin/deploy.sh <commit-sha> backend,web
#
# <services>: backend, web, backend,web hoặc none (chỉ cập nhật compose.yaml/Caddyfile).
# Token GitHub đọc từ stdin, dùng để kéo image từ ghcr.io và tải file cấu hình; không lưu lại.
set -euo pipefail

REPO="nguyenhuyhoang241298/tox"
IMAGE_PREFIX="ghcr.io/${REPO}"
APP_DIR="/srv/tox"

log() { echo "[deploy] $*"; }
die() {
	echo "[deploy] LỖI: $*" >&2
	exit 1
}

# Tham số lấy từ lệnh SSH (forced command) hoặc từ dòng lệnh khi chạy tay
read -r -a args <<<"${SSH_ORIGINAL_COMMAND:-$*}"
[[ ${#args[@]} -eq 2 ]] || die "cách dùng: deploy.sh <commit-sha> <backend,web|backend|web|none>"
sha="${args[0]}"
services="${args[1]}"
[[ $sha =~ ^[0-9a-f]{40}$ ]] || die "commit sha phải đủ 40 ký tự hex"
[[ $services =~ ^(none|backend|web|backend,web|web,backend)$ ]] || die "services không hợp lệ: $services"

IFS= read -r token || die "thiếu GitHub token ở stdin"
[[ -n $token ]] || die "GitHub token rỗng"

cd "$APP_DIR"

# Mỗi lúc chỉ một lần deploy
exec 9>"$APP_DIR/.deploy.lock"
flock -w 600 9 || die "đang có lần deploy khác"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
# Thông tin đăng nhập ghcr.io chỉ nằm trong thư mục tạm, xóa khi xong
export DOCKER_CONFIG="$tmp/docker"

gh_api() {
	curl -fsSL --retry 3 -H "Authorization: Bearer $token" -H "Accept: application/vnd.github+json" "$@"
}

# Chỉ deploy commit đã nằm trên main (chặn commit lạ, ví dụ từ fork)
status="$(gh_api "https://api.github.com/repos/$REPO/compare/main...$sha" |
	python3 -c 'import json,sys; print(json.load(sys.stdin)["status"])')"
[[ $status == "identical" || $status == "behind" ]] || die "commit $sha không nằm trên main (status: $status)"
log "Commit $sha, dịch vụ: $services"

# Cập nhật compose.yaml và Caddyfile theo commit
mkdir -p "$tmp/src" "$APP_DIR/caddy"
gh_api "https://api.github.com/repos/$REPO/tarball/$sha" |
	tar -xz -C "$tmp/src" --strip-components=1 --wildcards '*/deploy/compose.yaml' '*/deploy/caddy/Caddyfile'
cp "$tmp/src/deploy/compose.yaml" "$APP_DIR/compose.yaml"
caddy_changed=false
if ! cmp -s "$tmp/src/deploy/caddy/Caddyfile" "$APP_DIR/caddy/Caddyfile"; then
	cp "$tmp/src/deploy/caddy/Caddyfile" "$APP_DIR/caddy/Caddyfile"
	caddy_changed=true
fi

# Ghi tag image mới vào .env (compose đọc BACKEND_IMAGE, WEB_IMAGE từ đây)
touch "$APP_DIR/.env"
set_env() {
	if grep -q "^$1=" "$APP_DIR/.env"; then
		sed -i "s|^$1=.*|$1=$2|" "$APP_DIR/.env"
	else
		echo "$1=$2" >>"$APP_DIR/.env"
	fi
}
targets=()
[[ $services == *backend* ]] && targets+=(backend) && set_env BACKEND_IMAGE "$IMAGE_PREFIX-backend:sha-$sha"
[[ $services == *web* ]] && targets+=(web) && set_env WEB_IMAGE "$IMAGE_PREFIX-web:sha-$sha"

compose() { docker compose --project-directory "$APP_DIR" -f "$APP_DIR/compose.yaml" "$@"; }

if ((${#targets[@]} > 0)); then
	echo "$token" | docker login ghcr.io -u github-actions --password-stdin >/dev/null
	log "Kéo image: ${targets[*]}"
	compose pull "${targets[@]}"
	docker logout ghcr.io >/dev/null
fi

if [[ " ${targets[*]} " == *" backend "* ]]; then
	log "Chạy migration"
	compose run --rm migrate
fi

log "Khởi động dịch vụ"
compose up -d --remove-orphans --wait --wait-timeout 120 "${targets[@]}" caddy

if $caddy_changed; then
	log "Caddyfile thay đổi, reload Caddy"
	compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
fi

# Giữ image 14 ngày gần nhất để rollback
docker image prune -af --filter "until=336h" >/dev/null
log "Xong"
