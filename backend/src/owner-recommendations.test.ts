import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { createToken, type Role } from './auth.js'
import type { OwnerRecommendationStore } from './owner-recommendations.js'

const jwt = { secret: 'owner-recommendation-test-key-at-least-32-bytes', issuer: 'Replate.Api', audience: 'Replate.Client', expiresMinutes: 60 }
const path = '/api/owner/restaurants/7/production-recommendations'
const date = '2026-11-23'
const auth = (userId: number, role: Role = 'RestaurantOwner') =>
  `Bearer ${createToken({ userId, role, name: 'Test', email: 'test@replate.test' }, jwt).token}`

function setup() {
  const menus = [
    { menuId: 1, menuName: 'Nasi Ayam', recommendation: { recommendedQuantity: 24, predictedDemand: 21.5, insight: 'Estimasi', generatedAt: '2026-11-22T00:00:00.000Z', modelVersion: 'baseline' } },
    { menuId: 2, menuName: 'Sup', recommendation: null },
  ]
  const readForOwner = vi.fn<OwnerRecommendationStore['readForOwner']>().mockResolvedValue(menus)
  const app = createApp({ users: { findByEmail: vi.fn(), create: vi.fn() }, jwt, frontendUrl: 'http://localhost:3000', ownerRecommendations: { readForOwner } })
  return { app, readForOwner, menus }
}

describe('GET owner production recommendations', () => {
  it('requires an owner JWT and rejects internal-key-only and customer requests', async () => {
    const { app, readForOwner } = setup()
    await request(app).get(path + '?date=' + date).set('x-api-key', 'internal-key').expect(401)
    await request(app).get(path + '?date=' + date).set('Authorization', auth(1, 'Customer')).expect(403)
    expect(readForOwner).not.toHaveBeenCalled()
  })

  it('passes ownership and exact date to the store and returns recommendation and missing rows', async () => {
    const { app, readForOwner, menus } = setup()
    await request(app).get(path + '?date=' + date).set('Authorization', auth(3))
      .expect('Cache-Control', 'no-store').expect(200, { targetDate: date, menus })
    expect(readForOwner).toHaveBeenCalledWith(3, 7, date)
  })

  it.each(['', '?date=2026-02-30', `?date=${date}&date=${date}`])('rejects an invalid date filter %s', async query => {
    const { app, readForOwner } = setup()
    await request(app).get(path + query).set('Authorization', auth(1)).expect(400)
    expect(readForOwner).not.toHaveBeenCalled()
  })

  it('conceals another owner’s restaurant and supports a restaurant without active menus', async () => {
    const { app, readForOwner } = setup()
    readForOwner.mockResolvedValueOnce(null).mockResolvedValueOnce([])
    await request(app).get(path + '?date=' + date).set('Authorization', auth(3)).expect(404)
    await request(app).get(path + '?date=' + date).set('Authorization', auth(4)).expect(200, { targetDate: date, menus: [] })
  })
})
