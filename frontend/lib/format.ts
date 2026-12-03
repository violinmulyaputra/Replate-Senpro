/* Format tanggal & jam tampilan (zona WIB). Pakai ini, jangan membuat Intl.DateTimeFormat baru per halaman. */
const WIB = 'Asia/Jakarta'
/** 09.50 */
export const wibTime = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: WIB })
/** 3 Des */
export const wibDayMonth = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: WIB })
/** 3 Des 2026 */
export const wibDate = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: WIB })
/** 3 Desember 2026 */
export const wibDateLong = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: WIB })
/** Kamis, 3 Des 2026 */
export const wibWeekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: WIB })

/* Tanggal kalender tanpa jam (YYYY-MM-DD, mis. tanggal produksi): dibaca sebagai UTC agar tidak bergeser hari. */
const calendarLong = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const calendarWeekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const calendarValue = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00Z`)
/** "2026-12-03" → 3 Desember 2026 */
export const calendarDate = (value: string): string => calendarLong.format(calendarValue(value))
/** "2026-12-03" → Kamis, 3 Desember 2026 */
export const calendarDay = (value: string): string => calendarWeekday.format(calendarValue(value))

/** Display order number used across customer and owner screens, e.g. #RP-1042. */
export const orderNumber = (orderId: number) => `#RP-${orderId}`

/** Format rupiah tunggal di seluruh aplikasi (Rp15.000); implementasinya di lib/order-api. */
export { orderCurrency as rupiah } from './order-api'

export { pickupWindowLabel, type PickupWindowLabel } from './pickup-window'
