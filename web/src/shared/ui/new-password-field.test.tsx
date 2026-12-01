import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm, useWatch } from 'react-hook-form'
import { estimatePasswordStrength } from '../lib/password-strength'
import { NewPasswordField } from './new-password-field'

vi.mock('../lib/password-strength', () => ({
  estimatePasswordStrength: vi.fn(),
}))

function Harness({ error }: { error?: string }) {
  const { register, control } = useForm({ defaultValues: { secret: '' } })
  const password = useWatch({ control, name: 'secret' })
  return (
    <NewPasswordField
      label="Mật khẩu mới"
      registration={register('secret')}
      error={error}
      password={password}
    />
  )
}

test('wires the registration, hint, error and strength meter', async () => {
  vi.mocked(estimatePasswordStrength).mockResolvedValue({
    score: 3,
    label: 'Khá mạnh',
  } as never)
  const user = userEvent.setup()
  render(<Harness error="Lỗi mật khẩu" />)
  const input = screen.getByLabelText('Mật khẩu mới')
  expect(input).toHaveAttribute('id', 'secret')
  expect(input).toHaveAttribute('name', 'secret')
  expect(input).toHaveAttribute('autocomplete', 'new-password')
  expect(input).toHaveAttribute('type', 'password')
  expect(input).toHaveAccessibleDescription(
    'Ít nhất 12 ký tự. Nên dùng cụm từ dễ nhớ. Lỗi mật khẩu',
  )
  await user.type(input, 'mot cum tu dai')
  expect(await screen.findByText('Độ mạnh: Khá mạnh')).toBeVisible()
})
