import { render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { useOneTimeSearchParams } from './use-one-time-search-params'

function Probe() {
  const { error } = useOneTimeSearchParams(['error'], ['error_description'])
  const location = useLocation()
  return (
    <>
      <p data-testid="value">{String(error)}</p>
      <p data-testid="search">{location.search}</p>
    </>
  )
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
    </MemoryRouter>,
  )
}

test('returns the value seen on mount, then removes it from the URL and keeps other params', () => {
  renderAt('/login?error=x&error_description=y&redirectTo=%2Fa')
  expect(screen.getByTestId('value')).toHaveTextContent('x')
  expect(screen.getByTestId('search')).toHaveTextContent('?redirectTo=%2Fa')
})

test('returns null and leaves the URL alone when the param is missing', () => {
  renderAt('/login?redirectTo=%2Fa')
  expect(screen.getByTestId('value')).toHaveTextContent('null')
  expect(screen.getByTestId('search')).toHaveTextContent('?redirectTo=%2Fa')
})
