# syntax=docker/dockerfile:1
# Image web TOX: build SPA bằng Vite rồi phục vụ file tĩnh bằng Caddy (cổng 80, không TLS;
# TLS do Caddy ở biên lo, xem deploy/caddy/Caddyfile).

FROM node:24.11.1-alpine AS build
ARG PNPM_VERSION=10.33.0
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
# Vite nhúng biến VITE_* vào bundle lúc build
ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}
# Site key Turnstile (công khai). Thiếu thì bundle dùng key test của Cloudflare
ARG VITE_TURNSTILE_SITE_KEY
ENV VITE_TURNSTILE_SITE_KEY=${VITE_TURNSTILE_SITE_KEY}
# Hiện nút "Tiếp tục với Google" khi bằng "true" (bật cùng GOOGLE_CLIENT_ID/SECRET ở backend)
ARG VITE_GOOGLE_ENABLED
ENV VITE_GOOGLE_ENABLED=${VITE_GOOGLE_ENABLED}
RUN pnpm run build

FROM caddy:2.11.9-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80
