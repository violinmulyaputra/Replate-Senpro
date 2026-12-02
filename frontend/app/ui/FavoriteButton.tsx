'use client'

import { useSyncExternalStore } from 'react'
import { readFavorites, setFavorite } from '../../lib/favorites.mjs'
import './favorite-button.css'

const eventName = 'replate-favorites-change'
function subscribe(callback: () => void) {
  window.addEventListener(eventName, callback)
  window.addEventListener('storage', callback)
  return () => { window.removeEventListener(eventName, callback); window.removeEventListener('storage', callback) }
}
function storage() { try { return window.localStorage } catch { return null } }
export default function FavoriteButton({ id }: { id: number }) {
  const favorite = useSyncExternalStore(subscribe, () => readFavorites(storage()).includes(id), () => false)
  const label = favorite ? 'Hapus dari favorit' : 'Simpan ke favorit'
  return <button type="button" className="favorite-button" aria-label={label} aria-pressed={favorite} onClick={() => {
    if (setFavorite(storage(), id, !favorite)) window.dispatchEvent(new Event(eventName))
  }}><svg width="18" height="18" viewBox="0 0 24 24" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>{favorite ? 'Tersimpan' : 'Favorit'}</button>
}
