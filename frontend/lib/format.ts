export const wibTime = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })

/** Display order number used across customer and owner screens, e.g. #RP-1042. */
export const orderNumber = (orderId: number) => `#RP-${orderId}`
