export function normalizeCode(value) { return value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 12) }
export function splitCode(value) { const code = normalizeCode(value); return [code.slice(0, 4), code.slice(4, 8), code.slice(8, 12)] }
export function joinCode(groups) { return groups.map(normalizeCode).join('').slice(0, 12) }
export function parsePastedCode(value) {
  if (!/^[a-f\d\s-]+$/i.test(value)) return null
  const code = value.replace(/[\s-]/g, '').toUpperCase()
  return /^[A-F0-9]{12}$/.test(code) ? splitCode(code) : null
}
