export type DeviceKind = 'desktop' | 'phone' | 'tablet'

export type DeviceDescription = { label: string; kind: DeviceKind }

const UNKNOWN_DEVICE = 'Thiết bị không xác định'

// Thứ tự quan trọng: Edge, Opera, Samsung Internet có cả chữ "Chrome"; Chrome có cả chữ "Safari".
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\bOPR\/|\bOpera\b/, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bChrome\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
]

// iPhone/iPad trước macOS (UA của iOS có "like Mac OS X"); ChromeOS trước Linux.
const SYSTEMS: ReadonlyArray<readonly [RegExp, string, DeviceKind]> = [
  [/\biPhone\b/, 'iPhone', 'phone'],
  [/\biPad\b/, 'iPad', 'tablet'],
  [/\bAndroid\b/, 'Android', 'tablet'],
  [/\bWindows\b/, 'Windows', 'desktop'],
  [/\bCrOS\b/, 'ChromeOS', 'desktop'],
  [/\bMacintosh\b|\bMac OS X\b/, 'macOS', 'desktop'],
  [/\bLinux\b/, 'Linux', 'desktop'],
]

/**
 * Nhãn thô cho một phiên đăng nhập, ví dụ "Chrome trên Windows". Chỉ để người dùng nhận ra thiết bị của mình,
 * không dùng cho quyết định bảo mật. iPad ở chế độ máy tính gửi UA giống Mac nên hiện là macOS.
 */
export function describeUserAgent(
  ua: string | null | undefined,
): DeviceDescription {
  if (!ua) return { label: UNKNOWN_DEVICE, kind: 'desktop' }
  const browser = BROWSERS.find(([pattern]) => pattern.test(ua))?.[1]
  const system = SYSTEMS.find(([pattern]) => pattern.test(ua))
  let kind: DeviceKind = system?.[2] ?? 'desktop'
  // Android: điện thoại có "Mobile" trong UA, máy tính bảng thì không
  if (system?.[1] === 'Android' && /\bMobile\b/.test(ua)) kind = 'phone'

  const label =
    browser && system
      ? `${browser} trên ${system[1]}`
      : (browser ?? system?.[1] ?? UNKNOWN_DEVICE)
  return { label, kind }
}
