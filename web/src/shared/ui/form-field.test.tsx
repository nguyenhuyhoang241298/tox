import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FormField } from './form-field'
import { Input } from './input'

describe('FormField', () => {
  it('links label, description and error to the input', () => {
    render(
      <FormField
        id="email"
        label="Email"
        description="Dùng email thật"
        error="Email không hợp lệ"
      >
        <Input />
      </FormField>,
    )
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('id', 'email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    const ids = input.getAttribute('aria-describedby')?.split(' ') ?? []
    const error = screen.getByText('Email không hợp lệ')
    expect(error.closest('[role="alert"]')).toHaveAttribute('id', 'email-error')
    expect(ids).toEqual(['email-description', 'email-error'])
    expect(screen.getByText('Dùng email thật')).toHaveAttribute(
      'id',
      'email-description',
    )
  })

  it('has no error state or error id without error', () => {
    render(
      <FormField id="email" label="Email">
        <Input />
      </FormField>,
    )
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'false')
    expect(input).not.toHaveAttribute('aria-describedby')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('merges an existing aria-describedby', () => {
    render(
      <FormField id="x" label="X" error="Lỗi">
        <Input aria-describedby="extra" />
      </FormField>,
    )
    expect(screen.getByLabelText('X')).toHaveAttribute(
      'aria-describedby',
      'extra x-error',
    )
  })
})
