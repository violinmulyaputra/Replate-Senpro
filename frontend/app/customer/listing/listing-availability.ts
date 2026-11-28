import type { MarketplaceListing } from '../../../lib/customer-api'

export function isUnavailable(listing: MarketplaceListing) {
  return listing.availableQuantity < 1 || Date.parse(listing.pickupEnd) <= Date.now()
}

export function isMissingListing(cause: unknown) {
  // The marketplace endpoint uses the same 404 for missing and inactive listings.
  return cause instanceof Error && ['Listing not found.', 'Permintaan gagal (404).'].includes(cause.message)
}
