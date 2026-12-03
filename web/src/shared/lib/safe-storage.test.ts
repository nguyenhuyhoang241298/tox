import { readStorage, writeStorage } from './safe-storage'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

test('writes then reads a value', () => {
  writeStorage('k', 'v')
  expect(readStorage('k')).toBe('v')
})

test('missing key reads as null', () => {
  expect(readStorage('nope')).toBeNull()
})

test('blocked storage: read gives null and write does not throw', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked')
  })
  expect(readStorage('k')).toBeNull()
  expect(() => writeStorage('k', 'v')).not.toThrow()
})
