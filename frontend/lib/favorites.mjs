const key = 'replate-favorites-v1'
export function readFavorites(storage) {
  try {
    const value = JSON.parse(storage?.getItem(key) ?? '[]')
    return Array.isArray(value) ? [...new Set(value.filter(id => Number.isSafeInteger(id) && id > 0))] : []
  } catch { return [] }
}
export function setFavorite(storage, id, favorite) {
  try {
    if (!storage || !Number.isSafeInteger(id) || id < 1) return false
    const ids = readFavorites(storage).filter(item => item !== id)
    if (favorite) ids.push(id)
    storage.setItem(key, JSON.stringify(ids))
    return true
  } catch { return false }
}
