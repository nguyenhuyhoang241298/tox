import { Turnstile } from '@marsidev/react-turnstile'
import { env } from '@/shared/config'
import { CAPTCHA_LOAD_FAILED_MESSAGE, type Captcha } from '@/shared/lib'
import { FormAlert } from './form-alert'

/**
 * Widget Cloudflare Turnstile của form. Bình thường không hiện gì (`interaction-only`),
 * chỉ hiện ô tick khi Cloudflare cần; token hết hạn thì `useCaptcha` xin token mới.
 */
export function CaptchaField({ captcha }: { captcha: Captcha }) {
  return (
    <>
      {captcha.loadFailed && (
        <FormAlert>{CAPTCHA_LOAD_FAILED_MESSAGE}</FormAlert>
      )}
      <Turnstile
        siteKey={env.VITE_TURNSTILE_SITE_KEY}
        options={{
          appearance: 'interaction-only',
          refreshExpired: 'manual',
          language: 'vi',
          size: 'flexible',
        }}
        // Script của Cloudflare bị chặn: thư viện chỉ báo lỗi khi có scriptOptions.onError
        scriptOptions={{ onError: captcha.widget.onError }}
        {...captcha.widget}
      />
    </>
  )
}
