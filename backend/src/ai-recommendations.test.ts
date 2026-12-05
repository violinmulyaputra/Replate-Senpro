import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import type { RecommendationStore } from './ai-recommendations.js'

const endpoint = '/api/ai/recommendations'
const key = 'internal-service-test-key-of-at-least-32-bytes'
const targetDate = '2026-10-27'
const generatedAt = '2026-10-26T19:00:00+00:00'
const modelVersion = 'baseline-median-v0.1.0'
const recommendation = { menuId: 1, restaurantId: 2, targetDate, generatedAt, modelVersion,
  predictedDemand: 22.5, recommendedQuantity: 25, insight: 'Perkiraan 22,5 porsi.' }
const skipped = { menuId: 3, restaurantId: 2, code: 'INSUFFICIENT_DATA', reason: 'Riwayat belum cukup.' }
const run = { schemaVersion: '1', synthetic: false, targetDate, generatedAt, modelVersion,
  recommendations: [recommendation], skipped: [skipped], validationIssues: [], config: {} }

function setup(allowSynthetic = false) {
  const saveRun = vi.fn<RecommendationStore['saveRun']>().mockResolvedValue('saved')
  const app = createApp({
    users: { findByEmail: vi.fn(), create: vi.fn() },
    jwt: { secret: 'separate-test-jwt-secret-at-least-32-bytes', issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 },
    frontendUrl: 'http://localhost:3000',
    aiRecommendations: { store: { saveRun }, apiKey: key, allowSynthetic },
  })
  return { app, saveRun }
}

describe('POST /api/ai/recommendations', () => {
  it('requires the service key before parsing the body', async () => {
    const { app, saveRun } = setup()
    await request(app).post(endpoint).type('json').send('{').expect(401)
    await request(app).post(endpoint).set('x-api-key', 'wrong').send(run).expect(401)
    expect(saveRun).not.toHaveBeenCalled()
  })

  it.each([
    { ...run, schemaVersion: '2' },
    { ...run, synthetic: 'false' },
    { ...run, targetDate: '2026-02-30' },
    { ...run, generatedAt: '2026-10-26T19:00:00.123100Z', recommendations: [
      { ...recommendation, generatedAt: '2026-10-26T19:00:00.123100Z' },
    ] },
    { ...run, generatedAt: '2026-10-26T19:00:00.123Z', recommendations: [
      { ...recommendation, generatedAt: '2026-10-26T19:00:00.123900Z' },
    ] },
    { ...run, recommendations: [{ ...recommendation, restaurantId: 0 }] },
    { ...run, recommendations: [{ ...recommendation, recommendedQuantity: -1 }] },
    { ...run, recommendations: [{ ...recommendation, predictedDemand: 1e16 }] },
    { ...run, recommendations: [{ ...recommendation, modelVersion: 'different' }] },
    { ...run, modelVersion: 'mixed-v0.1.0', config: { predictor: 'ridge' },
      recommendations: [{ ...recommendation, modelVersion: 'mixed-v0.1.0' }] },
    { ...run, modelVersion: 'mixed-v0.1.0', config: { predictor: 'ridge' },
      recommendations: [recommendation, { ...recommendation, menuId: 2, modelVersion: 'ridge-v0.2.0' }] },
    { ...run, recommendations: [{ ...recommendation, targetDate: '2026-10-28' }] },
    { ...run, recommendations: [{ ...recommendation, generatedAt: '2026-10-26T20:00:00Z' }] },
    { ...run, recommendations: [recommendation, recommendation] },
    { ...run, skipped: [{ ...skipped, menuId: recommendation.menuId }] },
  ])('rejects invalid payload %# before storage', async (body) => {
    const { app, saveRun } = setup()
    await request(app).post(endpoint).set('x-api-key', key).send(body).expect(400)
    expect(saveRun).not.toHaveBeenCalled()
  })

  it('accepts a synthetic median run locally and a skipped-only run', async () => {
    const { app, saveRun } = setup(true)
    const syntheticRun = { ...run, synthetic: true }
    await request(app).post(endpoint).set('x-api-key', key).send(syntheticRun).expect(200, { saved: 1, skipped: 1 })
    expect(saveRun).toHaveBeenCalledWith(syntheticRun)
    await request(app).post(endpoint).set('x-api-key', key).send({ ...run, recommendations: [] }).expect(200, { saved: 0, skipped: 1 })
  })

  it('rejects synthetic runs outside the local database', async () => {
    const { app, saveRun } = setup()
    await request(app).post(endpoint).set('x-api-key', key).send({ ...run, synthetic: true }).expect(400)
    expect(saveRun).not.toHaveBeenCalled()
  })

  it('accepts a configured median prefix outside the mixed version format', async () => {
    const { app, saveRun } = setup()
    const modelVersion = 'mixed-vendor-v0.1.0'
    const customRun = { ...run, modelVersion, config: { predictor: 'median' },
      recommendations: [{ ...recommendation, modelVersion }] }
    await request(app).post(endpoint).set('x-api-key', key).send(customRun).expect(200)
    expect(saveRun).toHaveBeenCalledExactlyOnceWith(customRun)
  })

  it('accepts distinct Ridge and median versions while restricting synthetic runs', async () => {
    const local = setup(true)
    const outside = setup()
    const mixed = {
      ...run, modelVersion: 'mixed-v0.1.0', config: { predictor: 'ridge' },
      recommendations: [recommendation, { ...recommendation, menuId: 2, modelVersion: 'ridge-v0.1.0' }],
    }
    await request(outside.app).post(endpoint).set('x-api-key', key).send(mixed).expect(200, { saved: 2, skipped: 1 })
    expect(outside.saveRun).toHaveBeenCalledExactlyOnceWith(mixed)
    const synthetic = { ...mixed, synthetic: true }
    await request(local.app).post(endpoint).set('x-api-key', key).send(synthetic).expect(200)
    await request(outside.app).post(endpoint).set('x-api-key', key).send(synthetic).expect(400)
    expect(outside.saveRun).toHaveBeenCalledTimes(1)
  })

  it('rejects a batch with invalid menu ownership', async () => {
    const { app, saveRun } = setup()
    saveRun.mockResolvedValueOnce('invalid-menu')
    await request(app).post(endpoint).set('x-api-key', key).send(run).expect(400)
  })

  it('allows valid diagnostic metadata over 16 KB but caps the full body', async () => {
    const { app, saveRun } = setup()
    await request(app).post(endpoint).set('x-api-key', key)
      .send({ ...run, config: { note: 'x'.repeat(18_000) } }).expect(200)
    await request(app).post(endpoint + '/').set('x-api-key', key)
      .send({ ...run, config: { note: 'x'.repeat(270_000) } })
      .expect(413, { status: 413, title: 'Recommendation run exceeds 256 KB.' })
    expect(saveRun).toHaveBeenCalledTimes(1)
  })
})
