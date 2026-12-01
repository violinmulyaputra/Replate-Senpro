import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import type { TrainingDataStore } from './ai-training-data.js'

const key = 'a-dedicated-test-service-key-with-32-bytes'
const route = '/api/ai/training-data'
const valid = '?restaurantId=2&from=2026-02-01&to=2026-02-03'
const history = { menus: [], productionRecords: [], surplusListings: [] }

function setup(enabled = true) {
  const exportHistory = vi.fn<TrainingDataStore['exportHistory']>().mockResolvedValue(history)
  const listRestaurantIds = vi.fn<TrainingDataStore['listRestaurantIds']>().mockResolvedValue([7, 12])
  const app = createApp({
    users: { findByEmail: vi.fn(), create: vi.fn() },
    jwt: { secret: 'separate-test-jwt-secret-at-least-32-bytes', issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 },
    frontendUrl: 'http://localhost:3000',
    ...(enabled ? { aiTraining: { store: { exportHistory, listRestaurantIds }, apiKey: key } } : {}),
  })
  return { app, exportHistory, listRestaurantIds }
}

it('exposes only eligible restaurant IDs to the internal service', async () => {
  const { app, listRestaurantIds } = setup()
  await request(app).get('/api/ai/restaurants').expect(401)
  expect(listRestaurantIds).not.toHaveBeenCalled()
  await request(app).get('/api/ai/restaurants').set('x-api-key', key)
    .expect('Cache-Control', 'no-store').expect(200, { restaurants: [{ restaurantId: 7 }, { restaurantId: 12 }] })
})

describe('GET /api/ai/training-data', () => {
  it('is unavailable when the service key is not configured', async () => {
    const { app } = setup(false)
    await request(app).get(route + valid).set('x-api-key', key).expect(404)
  })

  it('rejects missing and incorrect service keys before querying history', async () => {
    const { app, exportHistory } = setup()
    await request(app).get(route + valid).expect(401)
    await request(app).get(route + valid).set('x-api-key', 'wrong-key').expect(401)
    expect(exportHistory).not.toHaveBeenCalled()
  })

  it.each([
    '?from=2026-02-01&to=2026-02-03',
    '?restaurantId=2147483648&from=2026-02-01&to=2026-02-03',
    '?restaurantId=2&from=2026-02-30&to=2026-03-03',
    '?restaurantId=2&from=2026-02-03&to=2026-02-01',
    '?restaurantId=2&from=2026-01-01&to=2026-04-23',
    valid + '&restaurantId=3',
    valid + '&from=2026-02-02',
  ])('rejects invalid filters %s', async (query) => {
    const { app, exportHistory } = setup()
    await request(app).get(route + query).set('x-api-key', key).expect(400)
    expect(exportHistory).not.toHaveBeenCalled()
  })

  it('returns the pipeline envelope and forwards validated filters', async () => {
    const { app, exportHistory } = setup()
    const { body } = await request(app).get(route + valid).set('x-api-key', key).expect('Cache-Control', 'no-store').expect(200)
    expect(exportHistory).toHaveBeenCalledWith({ restaurantId: 2, from: '2026-02-01', to: '2026-02-03' })
    expect(body).toEqual({ schemaVersion: '1', synthetic: false, exportedAt: expect.any(String), ...history })
  })

  it('returns 404 for an unknown restaurant', async () => {
    const { app, exportHistory } = setup()
    exportHistory.mockResolvedValueOnce(null)
    await request(app).get(route + valid).set('x-api-key', key).expect(404)
  })
})
