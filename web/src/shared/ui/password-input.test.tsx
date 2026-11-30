import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PasswordInput } from './password-input'

describe('PasswordInput', () => {
  it('is hidden by default and toggles visibility', async () => {
    const user = userEvent.setup()
    render(<PasswordInput aria-label="Mật khẩu" />)
    const input = screen.getByLabelText('Mật khẩu')
    expect(input).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(input).toHaveAttribute('type', 'text')
    const hide = screen.getByRole('button', { name: 'Ẩn mật khẩu' })
    // Nhãn đổi theo trạng thái nên không dùng aria-pressed (tránh đọc trùng nghĩa)
    expect(hide).not.toHaveAttribute('aria-pressed')
    await user.click(hide)
    expect(input).toHaveAttribute('type', 'password')
  })

  it('toggle does not submit the form', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <PasswordInput aria-label="Mật khẩu" />
      </form>,
    )
    await user.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('disables the toggle together with the input', () => {
    render(<PasswordInput aria-label="Mật khẩu" disabled />)
    expect(screen.getByLabelText('Mật khẩu')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hiện mật khẩu' })).toBeDisabled()
  })

  it('forwards ref to the input', () => {
    const ref = { current: null as HTMLInputElement | null }
    render(<PasswordInput aria-label="Mật khẩu" ref={ref} />)
    expect(ref.current).toBe(screen.getByLabelText('Mật khẩu'))
  })
})
