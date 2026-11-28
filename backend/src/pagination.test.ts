import { expect, it } from 'vitest'
import { parseLimit } from './pagination.js'

it('accepts optional limits from 1 through 100 and rejects malformed values', () => {
  expect(parseLimit(undefined)).toBeUndefined()
  expect(parseLimit('1')).toBe(1)
  expect(parseLimit('100')).toBe(100)
  for (const value of ['0', '-1', '101', '1.5', '', '1e2', ['2']]) expect(parseLimit(value)).toBeNull()
})
