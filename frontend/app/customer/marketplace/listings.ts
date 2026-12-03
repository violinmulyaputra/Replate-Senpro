import { customerToken, publicRequest, readCart, saveCart, type MarketplaceListing } from '../../../lib/customer-api'

export const wibDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta',
})
export { wibTime } from '../../../lib/format'

export const categories = {
  All: 'Semua', Meals: 'Makanan', Bakery: 'Roti & pastry', Drinks: 'Minuman', Others: 'Lainnya',
}
export type Category = keyof typeof categories

export function categoryFor(value: string): Exclude<Category, 'All'> {
  if (/bakery|pastry|roti|kue/i.test(value)) return 'Bakery'
  if (/minuman|drinks?|beverages?|coffee|\btea\b/i.test(value)) return 'Drinks'
  if (/lainnya|other/i.test(value)) return 'Others'
  return 'Meals'
}

export function endingToday(listings: MarketplaceListing[], now: number) {
  const today = wibDate.format(now)
  return listings.filter(item => {
    const end = Date.parse(item.pickupEnd)
    return end > now && wibDate.format(end) === today
  }).sort((a, b) => Date.parse(a.pickupEnd) - Date.parse(b.pickupEnd)).slice(0, 2)
}

export async function addListing(item: MarketplaceListing) {
  const token = customerToken()
  const firstId = readCart()[0]?.surplusListingId
  const fresh = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${item.surplusListingId}`)
  if (firstId !== undefined && firstId !== fresh.surplusListingId) {
    const existing = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${firstId}`)
    if (existing.restaurant.restaurantId !== fresh.restaurant.restaurantId) {
      throw new Error('Keranjang hanya dapat berisi makanan dari satu restoran. Selesaikan atau kosongkan keranjang terlebih dahulu.')
    }
  }

  if (!token || customerToken() !== token) throw new Error('Sesi berubah. Coba lagi.')
  const cart = readCart()
  if (cart.length && cart[0].surplusListingId !== (firstId ?? fresh.surplusListingId)) {
    throw new Error('Keranjang berubah. Coba tambahkan lagi.')
  }
  const line = cart.find(({ surplusListingId }) => surplusListingId === fresh.surplusListingId)
  if (fresh.availableQuantity <= (line?.quantity ?? 0)) {
    throw new Error('Jumlah di keranjang sudah mencapai batas porsi yang tersedia.')
  }
  if (line) line.quantity += 1
  else cart.push({ surplusListingId: fresh.surplusListingId, quantity: 1 })
  saveCart(cart)
}

/** Kurangi satu porsi dari keranjang; baris dihapus bila jumlahnya habis. */
export function removeOne(listingId: number): void {
  const cart = readCart()
    .map(line => line.surplusListingId === listingId ? { ...line, quantity: line.quantity - 1 } : line)
    .filter(line => line.quantity > 0)
  saveCart(cart)
}

export type Coords = { lat: number; lng: number }

/** Jarak garis lurus (haversine) dari posisi pengguna ke restoran, dalam km. Null jika restoran belum punya titik lokasi. */
export function distanceKm(from: Coords, place: { latitude: number | null; longitude: number | null }): number | null {
  if (place.latitude == null || place.longitude == null) return null
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(place.latitude - from.lat)
  const dLng = rad(place.longitude - from.lng)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(place.latitude)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} m`
  return `${km.toLocaleString('id-ID', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`
}
