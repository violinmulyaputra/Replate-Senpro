'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { customerToken, publicRequest, readCart, type MarketplaceListing } from '../../lib/customer-api'
import { loginUrl } from '../../lib/return-url.mjs'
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

  // Guests may browse; login is only required when adding to the cart.
  useEffect(() => {
    void (async () => {
      setToken(customerToken())
      setCartCount(countCart())
    })()
  }, [])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      publicRequest<MarketplaceListing[]>(`/api/marketplace/listings${query ? `?q=${encodeURIComponent(query)}` : ''}`)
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
  }, [query, retry])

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
    if (!token) { router.push(loginUrl('/customer/')); return }
    if (addPending.current) return
    addPending.current = true
    setAddingId(item.surplusListingId)
    setAdded(null)
    setCartError('')
    try {
      await addListing(item)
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
        <section className="rp-market__hero" aria-labelledby="market-title">
          <header className="cs-header">
            <h1 id="market-title">Makanan surplus tersedia</h1>
            <p className="cs-lead">{token
              ? 'Pilih, pesan, lalu ambil sendiri sesuai jam pickup.'
              : 'Lihat dulu tanpa akun. Masuk saat ingin memesan.'}</p>
          </header>
          <div className="rp-market__filters">
            <label className="rp-market__field">
              <Icon name="search" />
              <input type="search" aria-label="Cari makanan atau restoran" placeholder="Cari makanan atau restoran"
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
                icon={<Icon name="store" size={16} />} />
              <button type="button" className="rp-market__reset" onClick={resetFilters}>Reset filter</button>
            </div>
          </div>
        </section>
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
            {featured.length > 0 && <section className="rp-market__results rp-market__ending" aria-labelledby="ending-title">
              <div className="rp-market__results-head">
                <h2 id="ending-title">Segera berakhir</h2>
                <p className="rp-market__deadline"><Icon name="clock" size={16} />Pickup terdekat berakhir {wibTime.format(new Date(featured[0].pickupEnd))} WIB</p>
              </div>
              <div className="rp-market__grid">{featured.map(card)}</div>
            </section>}
            {remaining.length > 0 && <section className="rp-market__results">
              <div className="rp-market__results-head">
                <h2>{filtered ? 'Hasil pencarian' : 'Semua listing'}</h2>
                <span>{remaining.length} listing</span>
              </div>
              <div className="rp-market__grid">{remaining.map(card)}</div>
            </section>}
          </>}
      </main>
    </div>
  )
}
