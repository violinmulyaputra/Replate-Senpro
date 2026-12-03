import test from 'node:test'
import assert from 'node:assert/strict'
import { loginUrl, safeReturnPath } from '../lib/return-url.mjs'

test('accepts customer paths with query strings', () => {
  assert.equal(safeReturnPath('/customer/'), '/customer/')
  assert.equal(safeReturnPath('/customer/listing/?id=12'), '/customer/listing/?id=12')
  assert.equal(safeReturnPath('/customer/cart/'), '/customer/cart/')
})

test('rejects external, protocol-relative and non-customer targets', () => {
  for (const value of [
    'https://evil.example/customer/',
    '//evil.example/customer/',
    '/\\evil.example',
    '/customer/../owner/',
    '/owner/',
    'javascript:alert(1)',
    '/customer',
    '',
    null,
    undefined,
  ]) {
    assert.equal(safeReturnPath(value), null, String(value))
  }
})

test('builds an encoded login url and falls back when the target is unsafe', () => {
  assert.equal(loginUrl('/customer/listing/?id=12'), '/login/?next=%2Fcustomer%2Flisting%2F%3Fid%3D12')
  assert.equal(loginUrl('https://evil.example'), '/login/')
})
