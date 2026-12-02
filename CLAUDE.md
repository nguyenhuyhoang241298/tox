# CLAUDE.md

- Docs live in `docs/` (spec, architecture, design). Start with `docs/README.md`.
- UI work in `web/` MUST follow `docs/design/DESIGN.md`. Read it before creating or editing any
  component: use only semantic tokens from `web/src/app/styles/index.css`, reuse
  `web/src/shared/ui`, no hardcoded colors (`pnpm check:tokens` enforces it).
- No copy-paste in `web/`: when the same markup, hook, helper or message is needed a second time,
  move it to `shared/` (`shared/ui` for components, `shared/lib` for hooks/helpers/copy) and reuse
  it; refactor the existing copies in the same change. Already shared: `FormAlert` (form-level
  error box; optional `action` prop renders e.g. a link inside the alert),
  `useResendVerificationEmail`, `throwIfAuthError`, `AuthApiError`,
  `RATE_LIMITED_MESSAGE`, `StatusPanel`, `PasswordStrengthMeter`, `toAuthErrorMessage` /
  `isRateLimited`, `newPasswordSchema`, `PASSWORD_ERROR_MESSAGES`, `AuthPageShell` (auth page
  layout: logo + card), `NewPasswordField`, `useHashToken`, `useCaptcha` (Turnstile token; `submit()` sends it and resets the widget),
  `CaptchaField`, `captchaHeaders`, `toCaptchaErrorMessage`, `CAPTCHA_PENDING_LABEL`, `FormAlert variant="success"`,
  `GoogleSignInButton` (props `callbackPath`, `errorPath`; shows `?error=` from the server) + `AuthDivider`,
  `useGoogleSignIn`, `useOAuthError`, `toGoogleErrorMessage` (`shared/lib/google-sign-in`),
  shadcn `Sidebar` (+ `Sheet`, `Tooltip`, `Separator`, `Skeleton`; add more with `pnpm dlx shadcn@latest add`, never
  overwrite `button`/`input`), `useIsMobile`, `AppShell` (`widgets/app-shell`, menu in `MAIN_NAV`), settings sections
  (`SETTINGS_SECTIONS` in `pages/settings`: new section = entry + page + child route); test helpers in
  `shared/lib/testing` (`captchaFormContract`, `turnstileMock`). Check `shared/` before writing
  something new.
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
