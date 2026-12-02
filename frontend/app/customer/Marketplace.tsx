'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { customerRequest, customerToken, readCart, type MarketplaceListing } from '../../lib/customer-api'
import { readSession } from '../../lib/session'
import Icon from '../ui/Icon'
import StateBlock from '../ui/StateBlock'
import Select from '../ui/Select'
import CustomerNav from './CustomerNav'
import ListingCard from './ListingCard'
import { addListing, categories, categoryFor, endingToday, wibTime, type Category } from './marketplace/listings'

const countCart = () => readCart().reduce((sum, item) => sum + item.quantity, 0)

export default function Marketplace() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<Category>('All')
  const [location, setLocation] = useState('')
  const [listings, setListings] = useState<MarketplaceListing[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [cartCount, setCartCount] = useState(0)
  const [addingId, setAddingId] = useState<number | null>(null)
  const addPending = useRef(false)
  const [cartError, setCartError] = useState('')
  const [added, setAdded] = useState<MarketplaceListing | null>(null)
  const [now, setNow] = useState(0)
  const query = search.trim()

  useEffect(() => {
    void (async () => {
      const value = customerToken()
      if (!value) { router.replace('/login/'); return }
      setToken(value)
      setName(readSession()?.name.trim().split(/\s+/)[0] ?? '')
      setCartCount(countCart())
    })()
  }, [router])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      customerRequest<MarketplaceListing[]>(`/api/marketplace/listings${query ? `?q=${encodeURIComponent(query)}` : ''}`, token)
        .then(items => {
          if (cancelled) return
          setListings(items)
          setNow(Date.now())
        })
        .catch(cause => {
          if (!cancelled) setError(cause instanceof Error ? cause.message : 'Marketplace belum dapat dimuat.')
        })
        .finally(() => { if (!cancelled) setLoading(false) })
    }, query ? 200 : 0)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [query, retry, token])

  function changeSearch(value: string) {
    if (value.trim() !== query) {
      setLoading(true)
      setError('')
    }
    setSearch(value)
  }

  function resetFilters() {
    changeSearch('')
    setCategory('All')
    setLocation('')
  }

  async function handleAdd(item: MarketplaceListing) {
    if (!token || addPending.current) return
    addPending.current = true
    setAddingId(item.surplusListingId)
    setAdded(null)
    setCartError('')
    try {
      await addListing(item, token)
      setAdded(item)
    } catch (cause) {
      setCartError(cause instanceof Error ? cause.message : 'Makanan belum dapat ditambahkan.')
    } finally {
      setCartCount(countCart())
      setAddingId(null)
      addPending.current = false
    }
  }

  const filtered = Boolean(query || category !== 'All' || location)
  const locations = [...new Set([...listings.map(item => item.restaurant.address), location])].filter(Boolean)
  const available = listings.filter(item =>
    (category === 'All' || categoryFor(item.category) === category) &&
    (!location || item.restaurant.address === location))
  const featured = filtered ? [] : endingToday(available, now)
  const remaining = available.filter(item => !featured.includes(item))
  const card = (item: MarketplaceListing) =>
    <ListingCard key={item.surplusListingId} listing={item} now={now} addingId={addingId} onAdd={handleAdd} />

  return (
    <div className="customer-app rp-market">
      <CustomerNav cartCount={cartCount} />
      <main className="cs-page rp-market__page">
        <header className="cs-header">
          <h1>Selamat datang, {name || 'Pahlawan Pangan'}</h1>
          <p className="cs-lead">Temukan makanan surplus hari ini. Ambil sendiri, nikmati setiap porsinya.</p>
        </header>
        <div className="rp-market__filters">
          <label className="rp-market__field">
            <Icon name="search" />
            <input type="search" aria-label="Cari makanan atau restoran" placeholder="Cari makanan lezat atau restoran…"
              value={search} onChange={event => changeSearch(event.target.value)} />
          </label>
          <div className="rp-market__categories" role="group" aria-label="Kategori makanan">
            {(Object.keys(categories) as Category[]).map(key => (
              <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}>{categories[key]}</button>
            ))}
          </div>
          <div className="rp-market__location">
            <Select label="Lokasi restoran" hideLabel value={location} onChange={setLocation}
              options={[{ value: '', label: 'Semua lokasi' }, ...locations.map(address => ({ value: address, label: address }))]}
              icon={<span aria-hidden="true">⌖</span>} />
            <button type="button" className="rp-market__reset" onClick={resetFilters}>Reset filter</button>
          </div>
        </div>
        {cartError && <StateBlock variant="error" title={cartError} />}
        {added && <StateBlock variant="success" title="1 porsi ditambahkan ke keranjang." text={`${added.menuName} • ${added.restaurant.name}`} />}
        {loading ? <StateBlock variant="loading" title="Mencari makanan surplus…" /> :
          error ? <StateBlock variant="error" title="Marketplace belum dapat dimuat." text={error} action={
            <button className="rp-btn rp-btn--primary rp-btn--block" onClick={() => {
              setError('')
              setLoading(true)
              setRetry(value => value + 1)
            }}>Muat ulang</button>
          } /> :
          !available.length ? <StateBlock variant="empty" title="Belum ada makanan tersedia" text="Coba ubah pencarian atau cek lagi nanti." action={
            <button className="rp-btn rp-btn--primary rp-btn--block" onClick={resetFilters}>Reset filter</button>
          } /> : <>
            {featured.length > 0 && <section className="cs-card cs-card--dark rp-market__ending">
              <h2>Segera Berakhir</h2>
              <p>Pickup terdekat berakhir pukul {wibTime.format(new Date(featured[0].pickupEnd))} WIB. Pastikan sempat mengambilnya.</p>
              <div className="rp-market__grid">{featured.map(card)}</div>
            </section>}
            {remaining.length > 0 && <section className="rp-market__results">
              <h2>{filtered ? 'Hasil pencarian' : 'Tersedia di Sekitarmu'}</h2>
              <div className="rp-market__grid">{remaining.map(card)}</div>
            </section>}
          </>}
      </main>
    </div>
  )
}
