import { describeUserAgent } from './describe-user-agent'

const UA = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  operaWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
  firefoxLinux:
    'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  safariIpad:
    'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeAndroidPhone:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeAndroidTablet:
    'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  samsungAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  chromeOs:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

test.each([
  [UA.chromeWindows, 'Chrome trên Windows', 'desktop'],
  [UA.edgeWindows, 'Edge trên Windows', 'desktop'],
  [UA.operaWindows, 'Opera trên Windows', 'desktop'],
  [UA.firefoxLinux, 'Firefox trên Linux', 'desktop'],
  [UA.safariMac, 'Safari trên macOS', 'desktop'],
  [UA.safariIphone, 'Safari trên iPhone', 'phone'],
  [UA.chromeIphone, 'Chrome trên iPhone', 'phone'],
  [UA.safariIpad, 'Safari trên iPad', 'tablet'],
  [UA.chromeAndroidPhone, 'Chrome trên Android', 'phone'],
  [UA.chromeAndroidTablet, 'Chrome trên Android', 'tablet'],
  [UA.samsungAndroid, 'Samsung Internet trên Android', 'phone'],
  [UA.chromeOs, 'Chrome trên ChromeOS', 'desktop'],
])('%s → %s (%s)', (ua, label, kind) => {
  expect(describeUserAgent(ua)).toEqual({ label, kind })
})

test('iPad gửi UA giống máy Mac thì hiện là macOS (không đoán theo màn hình cảm ứng)', () => {
  expect(describeUserAgent(UA.safariMac)).toEqual({
    label: 'Safari trên macOS',
    kind: 'desktop',
  })
})

test('chỉ đọc được hệ điều hành thì chỉ hiện hệ điều hành', () => {
  expect(describeUserAgent('SomeApp/1.0 (Android 14)')).toEqual({
    label: 'Android',
    kind: 'tablet',
  })
})

test.each([[''], [null], [undefined], ['curl/8.0.1']])(
  'không đọc được (%s) → Thiết bị không xác định',
  (ua) => {
    expect(describeUserAgent(ua)).toEqual({
      label: 'Thiết bị không xác định',
      kind: 'desktop',
    })
  },
)
