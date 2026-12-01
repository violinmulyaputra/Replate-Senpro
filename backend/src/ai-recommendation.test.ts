import jwt from 'jsonwebtoken'
import request from 'supertest'
import { expect, it, vi } from 'vitest'
import { createApp, type UserStore } from './app.js'
import { jakartaDate, type AiStore } from './ai-recommendation.js'

const key = 'a'.repeat(32)
const config = { secret: 'test-only-key-that-is-at-least-32-characters-long', issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 }
const users: UserStore = { findByEmail: async () => null, create: async () => { throw new Error('unused') } }
const item = { menuId: 1, restaurantId: 1, targetDate: '2026-12-02', predictedDemand: 22.5, recommendedQuantity: 27, insight: 'test', modelVersion: 'v1', generatedAt: '2026-12-01T19:00:00Z' }
const menu = { menuId: 1, name: 'Nasi Ayam', category: 'Meals', photoUrl: null, isActive: true, recommendation: null }
const store: AiStore = { trainingData: async () => ({ menus: [menu], productionRecords: [], surplusListings: [] }), saveRecommendation: async input => input.restaurantId === 1, ownerRecommendations: async (owner, restaurant) => owner === restaurant ? [menu] : null }
const app = (apiKey?: string, ai = store) => createApp({ users, jwt: config, frontendUrl: 'http://localhost:3000', ai, aiApiKey: apiKey })
const auth = `Bearer ${jwt.sign({ role: 'RestaurantOwner' }, config.secret, { subject: '1', issuer: config.issuer, audience: config.audience })}`

it('protects the machine endpoints and returns the training contract', async () => {
  expect((await request(app()).get('/api/ai/training-data')).status).toBe(503)
  expect((await request(app(key)).get('/api/ai/training-data')).status).toBe(401)
  expect((await request(app(key)).get('/api/ai/training-data').set('x-api-key', 'wrong')).status).toBe(401)
  const result = await request(app(key)).get('/api/ai/training-data').set('x-api-key', key)
  expect(result.body).toMatchObject({ schemaVersion: '1', menus: [menu], productionRecords: [], surplusListings: [] })
  expect(result.body.exportedAt).toBeTruthy()
})
it('validates, rejects synthetic and mismatched items, and saves valid values', async () => {
  const save = vi.fn(store.saveRecommendation)
  const instance = app(key, { ...store, saveRecommendation: save })
  expect((await request(instance).post('/api/ai/recommendations').set('x-api-key', key).send({})).status).toBe(400)
  expect((await request(instance).post('/api/ai/recommendations').set('x-api-key', key).send({ schemaVersion: '1', synthetic: true, recommendations: [] })).status).toBe(422)
  const result = await request(instance).post('/api/ai/recommendations').set('x-api-key', key).send({ schemaVersion: '1', recommendations: [item, { ...item, restaurantId: 2 }] })
  expect(result.body).toEqual({ saved: 1, rejected: [{ menuId: 1, reason: 'Menu not found in restaurant.' }] })
  expect(save).toHaveBeenCalledWith(item)
})
it('accepts large AI payloads but retains the global limit', async () => {
  const instance = app(key)
  const large = { schemaVersion: '1', recommendations: Array.from({ length: 100 }, () => item) }
  expect((await request(instance).post('/api/ai/recommendations').set('x-api-key', key).send(large)).status).toBe(200)
  expect((await request(instance).post('/api/auth/login').send({ data: 'x'.repeat(17000) })).status).toBe(413)
})
it('restricts owner access and defaults to tomorrow in Jakarta', async () => {
  const instance = app()
  expect((await request(instance).get('/api/owner/restaurants/1/production-recommendations')).status).toBe(401)
  expect((await request(instance).get('/api/owner/restaurants/2/production-recommendations').set('Authorization', auth)).status).toBe(404)
  const result = await request(instance).get('/api/owner/restaurants/1/production-recommendations').set('Authorization', auth)
  expect(result.body).toEqual({ targetDate: jakartaDate(1), items: [menu] })
})
