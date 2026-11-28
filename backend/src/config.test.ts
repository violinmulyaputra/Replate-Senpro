import { describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { createApp } from './app.js'
import { loadConfig } from './config.js'
import { selectPasswordResetSender, type PasswordResetSender } from './mailer.js'

const baseEnv = {
  DATABASE_URL: 'sqlserver://localhost:1433;database=test',
  JWT_SECRET: 'test-only-key-that-is-at-least-32-characters-long',
}
const jwt = { secret: baseEnv.JWT_SECRET, issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 }
const users = { findByEmail: async () => null, create: async () => { throw new Error('unused') } }

describe('DEV_RESET_LINK_LOG', () => {
  it('defaults to disabled', () => {
    expect(loadConfig(baseEnv).devResetLinkLog).toBe(false)
  })

  it('is enabled only by the literal value "true"', () => {
    expect(loadConfig({ ...baseEnv, DEV_RESET_LINK_LOG: 'true' }).devResetLinkLog).toBe(true)
    expect(loadConfig({ ...baseEnv, DEV_RESET_LINK_LOG: 'false' }).devResetLinkLog).toBe(false)
    expect(() => loadConfig({ ...baseEnv, DEV_RESET_LINK_LOG: 'yes' })).toThrow()
  })
})

describe('selectPasswordResetSender', () => {
  const smtpSender: PasswordResetSender = async () => {}
  const consoleSender: PasswordResetSender = async () => {}
  const factories = { smtp: vi.fn(() => smtpSender), console: vi.fn(() => consoleSender) }
  const smtp = { host: 'smtp.example.com', port: 587, user: 'u', password: 'p', from: 'no-reply@example.com' }

  it('uses SMTP whenever it is configured, even with the dev flag on', () => {
    expect(selectPasswordResetSender({ smtp, devResetLinkLog: true }, factories)).toBe(smtpSender)
  })

  it('logs reset links only when the dev flag is explicitly enabled', () => {
    expect(selectPasswordResetSender({ smtp: null, devResetLinkLog: true }, factories)).toBe(consoleSender)
  })

  it('disables password reset when neither SMTP nor the dev flag is set', () => {
    expect(selectPasswordResetSender({ smtp: null, devResetLinkLog: false }, factories)).toBeUndefined()
  })
})

describe('TRUST_PROXY', () => {
  it('defaults to 0 and accepts a hop count', () => {
    expect(loadConfig(baseEnv).trustProxy).toBe(0)
    expect(loadConfig({ ...baseEnv, TRUST_PROXY: '1' }).trustProxy).toBe(1)
    expect(() => loadConfig({ ...baseEnv, TRUST_PROXY: '-1' })).toThrow()
  })

  it('rate-limits per forwarded client IP when a proxy hop is trusted', async () => {
    const app = createApp({ users, jwt, frontendUrl: 'http://localhost:3000', authRateLimit: 1, trustProxy: 1 })
    const login = (ip: string) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({})
    expect((await login('203.0.113.1')).status).toBe(400)
    expect((await login('203.0.113.1')).status).toBe(429)
    expect((await login('203.0.113.2')).status).toBe(400)
  })
})
