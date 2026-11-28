import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCode, splitCode, joinCode, parsePastedCode } from '../lib/pickup-code.mjs'

test('pickup codes normalize, split and join hexadecimal characters', () => {
  assert.equal(normalizeCode('a1-zB2'), 'A1B2')
  assert.deepEqual(splitCode('a1b2-c3d4 e5f6'), ['A1B2', 'C3D4', 'E5F6'])
  assert.equal(joinCode(['A1B2', 'C3D4', 'E5F6']), 'A1B2C3D4E5F6')
})
test('paste accepts a complete code with separators and rejects invalid data', () => {
  assert.deepEqual(parsePastedCode('a1b2-c3d4 e5f6'), ['A1B2', 'C3D4', 'E5F6'])
  assert.deepEqual(parsePastedCode('a1b2c3d4e5f6'), ['A1B2', 'C3D4', 'E5F6'])
  assert.equal(parsePastedCode('A1B2-C3D4-G5F6'), null)
  assert.equal(parsePastedCode('A1B2'), null)
})
