import { apiUrl } from '../../../lib/api'

export type Restaurant = {
  restaurantId?: number
  name: string
  address: string
  phone: string
  businessEmail: string | null
  description: string | null
  tags: string[]
  logoUrl: string | null
  coverUrl: string | null
  pickupDirections: string | null
  latitude: number | null
  longitude: number | null
  openingStart: string | null
  openingEnd: string | null
  pickupStart: string | null
  pickupEnd: string | null
  isOpen: boolean
  notifyEmail: boolean
  notifyPush: boolean
}

export const empty: Restaurant = {
  name: '',
  address: '',
  phone: '',
  businessEmail: null,
  description: null,
  tags: [],
  logoUrl: null,
  coverUrl: null,
  pickupDirections: null,
  latitude: null,
  longitude: null,
  openingStart: null,
  openingEnd: null,
  pickupStart: null,
  pickupEnd: null,
  isOpen: true,
  notifyEmail: true,
  notifyPush: true,
}

export type ChangeRestaurant = <K extends keyof Restaurant>(key: K, value: Restaurant[K]) => void

export function token() {
  for (const storage of [sessionStorage, localStorage]) {
    try {
      const session = JSON.parse(storage.getItem('replate-session') ?? 'null')
      if (
        session?.role === 'RestaurantOwner' &&
        session?.token &&
        Date.parse(session.expiresAt) > Date.now()
      )
        return session.token as string
    } catch {
      /* malformed local session */
    }
  }
  return null
}

export async function request<T>(
  path: string,
  bearer: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${bearer}`, ...options?.headers },
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      title?: string
    } | null
    throw new Error(data?.title ?? `Permintaan gagal (${response.status}).`)
  }
  return response.json() as Promise<T>
}

