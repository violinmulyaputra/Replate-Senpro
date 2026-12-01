import { publicRequest, readCart, saveCart, type MarketplaceListing } from '../../../lib/customer-api'

export const wibDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta',
})
export { wibTime } from '../../../lib/format'

export const categories = {
  All: 'Semua', Meals: 'Makanan', Bakery: 'Roti & Pastry', Drinks: 'Minuman', Others: 'Lainnya',
}
export type Category = keyof typeof categories

export function categoryFor(value: string): Exclude<Category, 'All'> {
  if (/bakery|pastry|roti|kue/i.test(value)) return 'Bakery'
  if (/minuman|drinks?|beverages?|coffee|\btea\b/i.test(value)) return 'Drinks'
  if (/lainnya|other/i.test(value)) return 'Others'
  return 'Meals'
}

/** Local category photo for listings that have no uploaded photo (shared with the landing page). */
// Foto cadangan hanya untuk kategori yang punya foto yang sesuai. Minuman dan lainnya tidak diberi
// foto makanan lain supaya kartu tidak menampilkan isi yang salah.
export function fallbackPhoto(category: string): string | null {
  if (/bakery|pastry|roti|kue kering|croissant/i.test(category)) return '/landing/pastry.jpg'
  if (/dessert|cake|kue|manis/i.test(category)) return '/landing/cake.jpg'
  if (categoryFor(category) === 'Meals') return '/landing/rice-bowl.jpg'
  return null
}

export function endingToday(listings: MarketplaceListing[], now: number) {
  const today = wibDate.format(now)
  return listings.filter(item => {
    const end = Date.parse(item.pickupEnd)
    return end > now && wibDate.format(end) === today
  }).sort((a, b) => Date.parse(a.pickupEnd) - Date.parse(b.pickupEnd)).slice(0, 2)
}

export async function addListing(item: MarketplaceListing) {
  const firstId = readCart()[0]?.surplusListingId
  const fresh = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${item.surplusListingId}`)
  if (firstId !== undefined && firstId !== fresh.surplusListingId) {
    const existing = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${firstId}`)
    if (existing.restaurant.restaurantId !== fresh.restaurant.restaurantId) {
      throw new Error('Keranjang hanya dapat berisi makanan dari satu restoran. Selesaikan atau kosongkan keranjang terlebih dahulu.')
    }
  }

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
