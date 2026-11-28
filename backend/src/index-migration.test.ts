import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('marketplace index migration', () => {
  it('indexes status and pickup start in both schema and migration', () => {
    const schema = readFileSync(new URL('../prisma/schema.prisma', import.meta.url), 'utf8')
    const migration = readFileSync(new URL('../prisma/migrations/20261128000000_listing_status_pickup_index/migration.sql', import.meta.url), 'utf8')
    expect(schema).toContain('@@index([status, pickupStart], map: "IX_SurplusListings_Status_PickupStart")')
    expect(migration).toContain('[Status], [PickupStart]')
  })
})
