import { render, screen } from '@testing-library/react'
import { estimatePasswordStrength } from '../lib/password-strength'
import { PasswordStrengthMeter } from './password-strength-meter'

vi.mock('../lib/password-strength', () => ({
  estimatePasswordStrength: vi.fn(),
}))

const estimate = vi.mocked(estimatePasswordStrength)

beforeEach(() => {
  estimate.mockReset()
})

test('keeps showing the last result while recomputing, hides when empty', async () => {
  estimate.mockResolvedValue({ score: 3, label: 'Khá mạnh' } as never)
  const { rerender } = render(<PasswordStrengthMeter password="abcdefghijkl" />)
  expect(await screen.findByText('Độ mạnh: Khá mạnh')).toBeVisible()

  rerender(<PasswordStrengthMeter password="abcdefghijklm" />)
  // Không nhấp nháy: kết quả cũ vẫn hiện ngay sau khi gõ thêm
  expect(screen.getByText('Độ mạnh: Khá mạnh')).toBeVisible()

  rerender(<PasswordStrengthMeter password="" />)
  expect(screen.queryByText(/Độ mạnh/)).toBeNull()
})

test('renders nothing when the estimator fails to load', async () => {
  estimate.mockRejectedValue(new Error('chunk load failed'))
  const { container } = render(
    <PasswordStrengthMeter password="abcdefghijkl" />,
  )
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(container).toBeEmptyDOMElement()
})
