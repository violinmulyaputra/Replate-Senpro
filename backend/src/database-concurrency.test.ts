import { expect, it, vi } from 'vitest'
import { createDatabase } from './database.js'
import { Prisma } from './generated/prisma/client.js'

it('batches checkout reads and aborts when conditional allocation loses a race', async () => {
  const db = createDatabase('sqlserver://localhost:1433;database=test;user=sa;password=test;trustServerCertificate=true')
  const now = new Date('2026-01-01')
  const listing = (id: number) => ({ surplusListingId: id, availableQuantity: 1, pickupStart: new Date('2026-01-02'), pickupEnd: new Date('2026-01-03'), rescuePrice: new Prisma.Decimal(10), productionRecord: { menu: { restaurantId: 5 } } })
  const findMany = vi.fn().mockResolvedValue([listing(1), listing(2)])
  const updateMany = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
  const create = vi.fn()
  vi.spyOn(db.prisma, '$transaction').mockImplementation(async (callback: any) => callback({ surplusListing: { findMany, updateMany }, order: { create } }))
  expect(await db.marketplace.createOrder(1, [{ surplusListingId: 1, quantity: 1 }, { surplusListingId: 2, quantity: 1 }], now)).toBeNull()
  expect(findMany).toHaveBeenCalledTimes(1)
  expect(updateMany).toHaveBeenCalledTimes(2)
  expect(updateMany.mock.calls[1]![0].where).toMatchObject({ surplusListingId: 2, status: 'Active', availableQuantity: { gte: 1 } })
  expect(create).not.toHaveBeenCalled()
})

it('keeps listings orderable during the pickup window until pickupEnd', async () => {
  const db = createDatabase('sqlserver://localhost:1433;database=test;user=sa;password=test;trustServerCertificate=true')
  const now = new Date('2026-01-02T12:00:00Z')
  const findMany = vi.spyOn(db.prisma.surplusListing, 'findMany').mockResolvedValue([] as never)
  await db.marketplace.listListings({}, now)
  const where = findMany.mock.calls[0]![0]!.where!
  expect(where).toMatchObject({ pickupEnd: { gt: now } })
  expect(where).not.toHaveProperty('pickupStart')
})

it('does not complete an order if another request already verified pickup', async () => {
  const db = createDatabase('sqlserver://localhost:1433;database=test;user=sa;password=test;trustServerCertificate=true')
  const updatePickup = vi.fn().mockResolvedValue({ count: 0 })
  const updateOrder = vi.fn()
  const findFirst = vi.fn().mockResolvedValue({ status: 'Pending', pickup: { pickupId: 9, pickupCode: 'ABCDEF123456', verifiedAt: null, status: 'Pending' } })
  vi.spyOn(db.prisma, '$transaction').mockImplementation(async (callback: any) => callback({ order: { findFirst, updateMany: updateOrder }, pickup: { updateMany: updatePickup } }))
  expect(await db.marketplace.verifyPickup(2, 4, 'ABCDEF123456', new Date())).toBe('already-verified')
  expect(updatePickup.mock.calls[0]![0].where).toMatchObject({ pickupId: 9, pickupCode: 'ABCDEF123456', verifiedAt: null, status: 'Pending' })
  expect(updateOrder).not.toHaveBeenCalled()
})

it('reports a cancelled order distinctly and never verifies its pickup', async () => {
  const db = createDatabase('sqlserver://localhost:1433;database=test;user=sa;password=test;trustServerCertificate=true')
  const updatePickup = vi.fn()
  const findFirst = vi.fn().mockResolvedValue({ status: 'Cancelled', pickup: { pickupId: 9, pickupCode: 'ABCDEF123456', verifiedAt: null, status: 'Cancelled' } })
  vi.spyOn(db.prisma, '$transaction').mockImplementation(async (callback: any) => callback({ order: { findFirst }, pickup: { updateMany: updatePickup } }))
  expect(await db.marketplace.verifyPickup(2, 4, 'ABCDEF123456', new Date())).toBe('cancelled')
  expect(updatePickup).not.toHaveBeenCalled()
})

it('exposes the single-use pickup code only while the order is pending', async () => {
  const db = createDatabase('sqlserver://localhost:1433;database=test;user=sa;password=test;trustServerCertificate=true')
  const row = (status: string, pickupStatus: string) => ({
    orderId: 7, restaurantId: 4, status, totalAmount: new Prisma.Decimal(15000), orderedAt: new Date('2026-01-01'), restaurantNote: null, items: [],
    pickup: { pickupCode: 'ABCDEF123456', status: pickupStatus, estimatedPickupAt: new Date('2026-01-02'), verifiedAt: pickupStatus === 'Verified' ? new Date('2026-01-02') : null },
  })
  const findFirst = vi.spyOn(db.prisma.order, 'findFirst')
  findFirst.mockResolvedValueOnce(row('Pending', 'Pending') as never)
  expect((await db.marketplace.getOrder(1, 7))?.pickupCode).toBe('ABCDEF123456')
  findFirst.mockResolvedValueOnce(row('Completed', 'Verified') as never)
  expect((await db.marketplace.getOrder(1, 7))?.pickupCode).toBeNull()
  findFirst.mockResolvedValueOnce(row('Cancelled', 'Cancelled') as never)
  expect((await db.marketplace.getOrder(1, 7))?.pickupCode).toBeNull()
})
