import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fieldError } from '../app/auth/validation.ts'

test('auth validation preserves login, registration and confirmation limits', () => {
  const check = (name, value, minLength, maxLength, password = value, typeMismatch = false) =>
    fieldError({ name, value, minLength, maxLength, validity: { typeMismatch } }, password)
  assert.equal(check('password', 'a', -1, 128), '')
  assert.equal(check('password', '', -1, 128), 'Kata sandi wajib diisi.')
  assert.equal(check('password', '', 8, 128), 'Kata sandi minimal 8 karakter.')
  assert.equal(check('confirm', '', 8, 128), 'Konfirmasi kata sandi wajib diisi.')
  assert.equal(check('confirm', 'short', 8, 128, 'password'), 'Konfirmasi kata sandi tidak sama.')
  assert.equal(check('name', 'A', 2, 100), 'Nama lengkap minimal 2 karakter.')
  assert.equal(check('phone', 'abcdef', 6, 30), '')
  assert.equal(check('phone', 'a'.repeat(31), 6, 30), 'Nomor telepon maksimal 30 karakter.')
  assert.equal(check('email', 'invalid', -1, -1, '', true), 'Masukkan alamat email yang valid.')
})
