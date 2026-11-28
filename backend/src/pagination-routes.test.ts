import express from 'express'
import request from 'supertest'
import { expect, it, vi } from 'vitest'
import { addMarketplaceRoutes, type MarketplaceStore } from './marketplace.js'
import { addListingRoutes, type ListingStore } from './surplus-listing.js'
import { addMenuRoutes, type MenuStore } from './menu-production.js'

it('passes optional bounded limits to all list stores and rejects invalid limits', async () => {
  const app = express()
  const auth: express.RequestHandler = (_req, res, next) => { res.locals.ownerId = 1; next() }
  const market = { listListings: vi.fn().mockResolvedValue([]), listOrders: vi.fn().mockResolvedValue([]), listOwnerOrders: vi.fn().mockResolvedValue([]) }
  const listings = { list: vi.fn().mockResolvedValue([]) }
  const menus = { productionHistory: vi.fn().mockResolvedValue([]) }
  addMarketplaceRoutes(app, market as unknown as MarketplaceStore, auth, auth)
  addListingRoutes(app, listings as unknown as ListingStore, auth)
  addMenuRoutes(app, menus as unknown as MenuStore, auth, '/tmp/replate-test-uploads')
  const urls = ['/api/marketplace/listings', '/api/customer/orders', '/api/owner/orders', '/api/owner/restaurants/1/listings', '/api/owner/restaurants/1/production/history']
  for (const url of urls) {
    expect((await request(app).get(url)).status).toBe(200)
    expect((await request(app).get(`${url}?limit=2`)).status).toBe(200)
    expect((await request(app).get(`${url}?limit=101`)).status).toBe(400)
  }
  expect(market.listListings.mock.calls[0]![0]).toEqual({})
  expect(market.listListings.mock.calls[1]![0]).toEqual({ limit: 2 })
  expect(market.listOrders.mock.calls[1]).toEqual([1, 2])
  expect(market.listOwnerOrders.mock.calls[1]).toEqual([1, 2])
  expect(listings.list.mock.calls[1]).toEqual([1, 1, 2])
  expect(menus.productionHistory.mock.calls[1]).toEqual([1, 1, { limit: 2 }])
})
