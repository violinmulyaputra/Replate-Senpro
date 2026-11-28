'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { ownerRequest } from '../../lib/menu-api'
import { createOnce } from '../../lib/once.mjs'
import { readSession } from '../../lib/session'
import type { Restaurant } from './settings/restaurant-profile'

export type OwnerRestaurant = Restaurant
const fetchRestaurant = createOnce((token: string) => ownerRequest<OwnerRestaurant[]>('/api/owner/restaurants', token))
type Context = { restaurant: OwnerRestaurant | null; status: 'loading' | 'ready' | 'error'; error: string | null; loading: boolean; refresh: () => Promise<void>; setRestaurant: (restaurant: OwnerRestaurant | null) => void }
const RestaurantContext = createContext<Context | null>(null)
export const ownerRestaurantKey = (id: number) => `owner-restaurant-${id}`

export function OwnerRestaurantProvider({ children }: { children: ReactNode }) {
  const [restaurant, update] = useState<OwnerRestaurant | null>(null)
  const [status, setStatus] = useState<Context['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const setRestaurant = useCallback((value: OwnerRestaurant | null) => {
    update(value)
    const session = readSession()
    if (session) sessionStorage.setItem(ownerRestaurantKey(session.userId), JSON.stringify(value))
  }, [])
  const refresh = useCallback(async () => {
    const session = readSession()
    if (!session || session.role !== 'RestaurantOwner') { setStatus('ready'); return }
    setStatus('loading')
    try {
      const restaurants = await fetchRestaurant(session.token)
      setRestaurant(restaurants[0] ?? null)
      setError(null)
      setStatus('ready')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat restoran.')
      setStatus('error')
    }
  }, [setRestaurant])
  useEffect(() => {
    void Promise.resolve().then(() => {
    const session = readSession()
    if (session) {
      try {
        const cached = sessionStorage.getItem(ownerRestaurantKey(session.userId))
        if (cached !== null) update(JSON.parse(cached))
      } catch { /* Ignore invalid cache. */ }
    }
    void refresh()
    })
  }, [refresh])
  return <RestaurantContext.Provider value={{ restaurant, status, error, loading: status === 'loading', refresh, setRestaurant }}>{children}</RestaurantContext.Provider>
}
export function useOwnerRestaurant() {
  const context = useContext(RestaurantContext)
  if (!context) throw new Error('OwnerRestaurantProvider missing')
  return context
}
