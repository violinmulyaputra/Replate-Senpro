import test from 'node:test'
import assert from 'node:assert/strict'
import { isListingLive, listingDisplayStatus } from '../lib/listing-status.ts'

const now = Date.parse('2026-12-03T15:00:00Z')
const listing = (overrides) => ({ status: 'Active', availableQuantity: 3, pickupEnd: '2026-12-03T16:00:00Z', ...overrides })

test('keeps an active listing with stock and an open pickup window as Active', () => {
  assert.equal(listingDisplayStatus(listing({}), now), 'Active')
  assert.equal(isListingLive(listing({}), now), true)
})

test('marks an active listing without stock as SoldOut', () => {
  assert.equal(listingDisplayStatus(listing({ availableQuantity: 0 }), now), 'SoldOut')
  assert.equal(isListingLive(listing({ availableQuantity: 0 }), now), false)
})

test('marks an active listing whose pickup window has passed as Ended, even with stock left', () => {
  assert.equal(listingDisplayStatus(listing({ pickupEnd: '2026-12-03T15:00:00Z' }), now), 'Ended')
  assert.equal(listingDisplayStatus(listing({ pickupEnd: '2026-12-03T14:00:00Z', availableQuantity: 0 }), now), 'Ended')
})

test('leaves draft and closed listings unchanged', () => {
  assert.equal(listingDisplayStatus(listing({ status: 'Draft', availableQuantity: 0 }), now), 'Draft')
  assert.equal(listingDisplayStatus(listing({ status: 'Closed' }), now), 'Closed')
})
