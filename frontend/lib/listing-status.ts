/* Status listing untuk tampilan mitra. Tanpa import lain agar bisa diuji langsung dengan node --test. */
export type ListingDisplayStatus = 'Active' | 'Draft' | 'Closed' | 'SoldOut' | 'Ended'

type ListingLike = { status: string; availableQuantity: number; pickupEnd: string }

/**
 * Listing "Active" di database belum tentu tampil di marketplace: stok habis atau jam pickup sudah lewat.
 * Bedakan keduanya agar mitra tidak mengira listing itu masih bisa dipesan.
 */
export function listingDisplayStatus(listing: ListingLike, now = Date.now()): ListingDisplayStatus {
  if (listing.status !== 'Active') return listing.status === 'Draft' ? 'Draft' : 'Closed'
  if (Date.parse(listing.pickupEnd) <= now) return 'Ended'
  if (listing.availableQuantity < 1) return 'SoldOut'
  return 'Active'
}

/** Listing yang benar-benar tampil dan bisa dipesan di marketplace. */
export const isListingLive = (listing: ListingLike, now = Date.now()): boolean => listingDisplayStatus(listing, now) === 'Active'
