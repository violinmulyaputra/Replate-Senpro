export type Session = {
  userId: number
  name: string
  email: string
  phone?: string | null
  role: 'Customer' | 'RestaurantOwner'
  token: string
  expiresAt: string
}

const key = 'replate-session'

export function saveSession(session: Session, remember: boolean) {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
  ;(remember ? localStorage : sessionStorage).setItem(
    key,
    JSON.stringify(session),
  )
}

export function readSession(): Session | null {
  const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key)
  if (!raw) return null
  try {
    const session = JSON.parse(raw) as Session
    if (!session.token || new Date(session.expiresAt).getTime() <= Date.now()) {
      clearSession()
      return null
    }
    return session
  } catch {
    clearSession()
    return null
  }
}

export function clearSession() {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
}

/** Update fields of the stored session in place, keeping the storage (remembered or not) it lives in. */
export function updateSession(changes: Partial<Pick<Session, 'name' | 'email' | 'phone'>>) {
  const storage = sessionStorage.getItem(key) !== null ? sessionStorage : localStorage
  const current = readSession()
  if (!current) return null
  const next = { ...current, ...changes }
  storage.setItem(key, JSON.stringify(next))
  return next
}
