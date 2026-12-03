import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AccountProfile, AccountStore } from './account.js'
import { createApp, type UserStore } from './app.js'

const config = { secret: 'test-only-key-that-is-at-least-32-characters-long', issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 }
const users: UserStore = { findByEmail: async () => null, create: async () => { throw new Error('unused') } }
const auth = (id: number, role = 'Customer') => `Bearer ${jwt.sign({ role }, config.secret, { subject: String(id), issuer: config.issuer, audience: config.audience })}`

type Row = AccountProfile & { passwordHash: string }
let rows: Row[]

function memoryStore(): AccountStore {
  return {
    find: async (userId) => rows.find((row) => row.userId === userId) ?? null,
    updateProfile: async (userId, changes) => {
      const row = rows.find((item) => item.userId === userId)
      if (!row) return null
      if (rows.some((item) => item.userId !== userId && item.email === changes.email)) return 'duplicate-email'
      Object.assign(row, changes)
      return row
    },
    updatePassword: async (userId, passwordHash) => {
      const row = rows.find((item) => item.userId === userId)
      if (!row) return false
      row.passwordHash = passwordHash
      return true
    },
  }
}

const app = () => createApp({ users, accounts: memoryStore(), jwt: config, frontendUrl: 'http://localhost:3000', authRateLimit: 100 })

beforeEach(async () => {
  rows = [
    { userId: 1, name: 'Pembeli', email: 'pembeli@example.com', phone: null, role: 'Customer', passwordHash: await bcrypt.hash('rahasia123', 4) },
    { userId: 2, name: 'Pemilik', email: 'pemilik@example.com', phone: '0812', role: 'RestaurantOwner', passwordHash: await bcrypt.hash('rahasia123', 4) },
  ]
})

describe('account profile', () => {
  it('requires a signed-in user and returns the profile without the password hash', async () => {
    expect((await request(app()).get('/api/account')).status).toBe(401)
    const result = await request(app()).get('/api/account').set('Authorization', auth(1))
    expect(result.status).toBe(200)
    expect(result.body).toEqual({ userId: 1, name: 'Pembeli', email: 'pembeli@example.com', phone: null, role: 'Customer' })
  })

  it('works for restaurant owners too', async () => {
    const result = await request(app()).get('/api/account').set('Authorization', auth(2, 'RestaurantOwner'))
    expect(result.body.email).toBe('pemilik@example.com')
  })

  it('updates name, normalised email and phone', async () => {
    const result = await request(app()).patch('/api/account').set('Authorization', auth(1))
      .send({ name: '  Pembeli Baru ', email: 'BARU@Example.com', phone: '0812 3456 789' })
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ name: 'Pembeli Baru', email: 'baru@example.com', phone: '0812 3456 789' })
    expect(rows[0]?.email).toBe('baru@example.com')
  })

  it('clears an empty phone and rejects invalid data', async () => {
    const cleared = await request(app()).patch('/api/account').set('Authorization', auth(2, 'RestaurantOwner'))
      .send({ name: 'Pemilik', email: 'pemilik@example.com', phone: '' })
    expect(cleared.body.phone).toBeNull()
    const invalid = await request(app()).patch('/api/account').set('Authorization', auth(1))
      .send({ name: 'P', email: 'bukan-email', phone: 'abc' })
    expect(invalid.status).toBe(400)
  })

  it('rejects an email that belongs to another account', async () => {
    const result = await request(app()).patch('/api/account').set('Authorization', auth(1))
      .send({ name: 'Pembeli', email: 'pemilik@example.com', phone: null })
    expect(result.status).toBe(409)
  })
})

describe('account password', () => {
  it('changes the password only when the current password matches', async () => {
    const wrong = await request(app()).post('/api/account/password').set('Authorization', auth(1))
      .send({ currentPassword: 'salah12345', newPassword: 'barubaru123' })
    expect(wrong.status).toBe(400)
    expect(wrong.body.title).toBe('Current password is incorrect.')

    const ok = await request(app()).post('/api/account/password').set('Authorization', auth(1))
      .send({ currentPassword: 'rahasia123', newPassword: 'barubaru123' })
    expect(ok.status).toBe(204)
    expect(await bcrypt.compare('barubaru123', rows[0]?.passwordHash ?? '')).toBe(true)
  })

  it('rejects a short new password', async () => {
    const result = await request(app()).post('/api/account/password').set('Authorization', auth(1))
      .send({ currentPassword: 'rahasia123', newPassword: 'pendek' })
    expect(result.status).toBe(400)
  })
})
