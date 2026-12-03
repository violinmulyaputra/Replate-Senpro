// Tujuan kembali setelah login. Hanya path internal di bawah /customer/ yang diterima,
// supaya parameter ?next= tidak bisa dipakai untuk open redirect ke situs lain.
const ALLOWED_PREFIX = '/customer/'
const ORIGIN = 'https://replate.local'

/** @param {unknown} value @returns {string | null} */
export function safeReturnPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return null
  }
  let url
  try {
    url = new URL(value, ORIGIN)
  } catch {
    return null
  }
  if (url.origin !== ORIGIN || !url.pathname.startsWith(ALLOWED_PREFIX)) return null
  const normalized = `${url.pathname}${url.search}`
  return normalized === value ? normalized : null
}

/** @param {string} returnPath @returns {string} */
export function loginUrl(returnPath) {
  const safe = safeReturnPath(returnPath)
  return safe ? `/login/?next=${encodeURIComponent(safe)}` : '/login/'
}
