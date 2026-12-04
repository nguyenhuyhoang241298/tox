# CLAUDE.md

- Docs live in `docs/` (spec, architecture, design). Start with `docs/README.md`.
- Git: branch `<type>/<mã-task>-<mô-tả>` (vd. `feat/auth-34-passkey`), commit và tiêu đề PR theo Conventional
  Commits 1.0.0 (`feat(auth): …`, mã task ở footer `Refs: AUTH-34`). Chi tiết: `docs/conventions/git.md`.
  Áp dụng cả cho agent: không dùng branch tự sinh `claude/*`, tạo branch đúng quy ước trước khi commit/push.
- UI work in `web/` MUST follow `docs/design/DESIGN.md`. Read it before creating or editing any
  component: use only semantic tokens from `web/src/app/styles/index.css`, reuse
  `web/src/shared/ui`, no hardcoded colors (`pnpm check:tokens` enforces it).
- No copy-paste in `web/`: when the same markup, hook, helper or message is needed a second time,
  move it to `shared/` (`shared/ui` for components, `shared/lib` for hooks/helpers/copy) and reuse
  it; refactor the existing copies in the same change. Already shared: `FormAlert` (form-level
  error box; optional `action` prop renders e.g. a link inside the alert),
  `useResendVerificationEmail`, `throwIfAuthError`, `AuthApiError`,
  `RATE_LIMITED_MESSAGE`, `StatusPanel`, `PasswordStrengthMeter`, `toAuthErrorMessage` / `toRateLimitedOr` (không CAPTCHA, vd. passkey) /
  `isRateLimited`, `newPasswordSchema`, `PASSWORD_ERROR_MESSAGES`, `AuthPageShell` (auth page
  layout: logo + card), `NewPasswordField`, `useHashToken`, `useCaptcha` (Turnstile token; `submit()` sends it and resets the widget),
  `CaptchaField`, `captchaHeaders`, `toCaptchaErrorMessage`, `CAPTCHA_PENDING_LABEL`, `FormAlert variant="success"`,
  `GoogleSignInButton` + `toGoogleErrorMessage` (`features/google-sign-in`; `SignInForm`/`SignUpForm` nhận `aboveForm`),
  shadcn `Sidebar` (+ `Sheet`, `Tooltip`, `Separator`, `Skeleton`; add more with `pnpm dlx shadcn@latest add`, never
  overwrite `button`/`input`), `useIsMobile`, `useInFlightGuard` (chặn gửi hai lần theo key), `useOneTimeSearchParams` (đọc tham số URL một lần rồi xóa, vd. `?error=` của Google), `GoogleIcon`, `describeUserAgent` + `formatTimeAgo` (`shared/lib/format`), `isSessionNotFresh` / `toRateLimitedOr` (`shared/lib/auth-api`), `isWebAuthnSupported` / `isPasskeyCancel` / `isPlatformAuthenticatorAvailable` (`shared/lib/webauthn`), `ReauthAction` / `isSessionFresh` / `NoticeAlert` / `toErrorNotice` (`entities/session`; phiên quá 10 phút thì mời đăng nhập lại), `useActionNotice`, `usePendingVariables`, `useNow` (giờ hiện tại, tự cập nhật tới một mốc), `LoadErrorAlert`, `PasskeysCard` / `PasskeyNudge` (`features/passkeys`), `PasskeySignInButton` (`features/passkey-sign-in`), `AppShell` (`widgets/app-shell`, menu in `MAIN_NAV`), settings sections
  (`SETTINGS_SECTIONS` in `pages/settings`: new section = entry + page + child route); `AiChatWidget` (`features/ai-chat`, mount trong `AppShell` khi `user.aiChatEnabled`; hội thoại sống trong widget), `anthropicClient` (`shared/api`, SDK trỏ về backend), `readStorage` / `writeStorage` (`shared/lib`, localStorage bọc try/catch); `authClient` dùng `inferAdditionalFields` để `user.aiChatEnabled` có kiểu (thêm field vào `additionalFields` backend thì thêm ở đây); test helpers in
  `shared/lib/testing` (`captchaFormContract`, `turnstileMock`, `sseResponse` dựng Response SSE); E2E Playwright + passkey ảo: `pnpm e2e` trong `web/`, seed `E2E_SEED=1 pnpm e2e:seed` trong `backend/`. Check `shared/` before writing
  something new.
- Backend: API cần đăng nhập dùng `requireSession` / `requireFreshSession` (10 phút) / `isSessionFresh` ở
  `backend/src/common/middleware/requireSession.ts`. Better Auth đặt `freshAge: 0`, nên endpoint nhạy cảm có sẵn của
  Better Auth phải tự kiểm tra fresh trong before hook (`/unlink-account` đã có; `/delete-user` nếu bật).
- Every API call goes through a TanStack Query `useMutation`/`useQuery`; never call `authClient`
  or `fetch` from a click handler with ad-hoc `useState` loading flags. Disable the triggering
  button while the call is in flight so a double click or a second Enter cannot send it twice:
  `disabled={mutation.isPending}`, and for react-hook-form use
  `const busy = isSubmitting || mutation.isPending` (`isSubmitting` covers async validation
  before the mutation starts). Show a pending label (e.g. "Đang đăng nhập…") and add a test that
  two synchronous `fireEvent.click` calls send one request.
- Plugin Claude Code `superpowers` (obra/superpowers) được khai báo trong `.claude/settings.json`, tự
  cài khi mở project. Spec và plan của từng tính năng lưu ở `docs/superpowers/specs` và
  `docs/superpowers/plans`.
