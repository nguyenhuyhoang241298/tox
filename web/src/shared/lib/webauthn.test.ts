import {
  isPasskeyCancel,
  isPlatformAuthenticatorAvailable,
  isWebAuthnSupported,
} from './webauthn'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('WebAuthn is supported when window.PublicKeyCredential exists', () => {
  vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {})
  expect(isWebAuthnSupported()).toBe(true)
})

test('WebAuthn is not supported without window.PublicKeyCredential', () => {
  vi.stubGlobal('PublicKeyCredential', undefined)
  expect(isWebAuthnSupported()).toBe(false)
})

test.each([
  'ERROR_CEREMONY_ABORTED',
  'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
  'AUTH_CANCELLED',
])('%s means the user closed the passkey dialog', (code) => {
  expect(isPasskeyCancel({ status: 400, code })).toBe(true)
})

test.each([
  { status: 400, code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' },
  { status: 403, code: 'SESSION_NOT_FRESH' },
  { status: 500 },
  null,
  undefined,
  'ERROR_CEREMONY_ABORTED',
])('%o is not a cancel', (err) => {
  expect(isPasskeyCancel(err)).toBe(false)
})

test('platform authenticator: true only when the browser says so', async () => {
  const stub = (check: () => Promise<boolean>) =>
    vi.stubGlobal(
      'PublicKeyCredential',
      Object.assign(function () {}, {
        isUserVerifyingPlatformAuthenticatorAvailable: check,
      }),
    )
  stub(() => Promise.resolve(true))
  expect(await isPlatformAuthenticatorAvailable()).toBe(true)
  stub(() => Promise.resolve(false))
  expect(await isPlatformAuthenticatorAvailable()).toBe(false)
  stub(() => Promise.reject(new Error('x')))
  expect(await isPlatformAuthenticatorAvailable()).toBe(false)
  vi.stubGlobal('PublicKeyCredential', undefined)
  expect(await isPlatformAuthenticatorAvailable()).toBe(false)
})
