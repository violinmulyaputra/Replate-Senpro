export function parseLimit(value: unknown): number | undefined | null {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const limit = Number(value)
  return Number.isSafeInteger(limit) && limit <= 100 ? limit : null
}
