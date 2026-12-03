'use client'
import { rupiah } from '../../lib/format'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { customerToken, publicRequest, readCart, type CartLine, type MarketplaceListing } from '../../lib/customer-api'
import { loginUrl } from '../../lib/return-url.mjs'
import Icon, { type IconName } from '../ui/Icon'
import Notice from '../ui/Notice'
import StateBlock from '../ui/StateBlock'
import Select from '../ui/Select'
import Toast, { type ToastMessage } from '../ui/Toast'
import { useDragScroll } from '../ui/useDragScroll'
import CustomerNav from './CustomerNav'
import CustomerState from './CustomerState'
import ListingCard from './ListingCard'
import { addListing, removeOne, categories, categoryFor, distanceKm, endingToday, wibTime, type Category, type Coords } from './marketplace/listings'

const categoryIcons: Record<Category, IconName> = { All: 'grid', Meals: 'utensils', Bakery: 'croissant', Drinks: 'cup', Others: 'more' }
const NEAR = '__near'
const geoMessages = {
  locating: 'Mencari lokasimu…',
  denied: 'Izin lokasi ditolak. Aktifkan izin lokasi di browser untuk melihat restoran terdekat.',
  failed: 'Lokasimu belum dapat dideteksi. Coba lagi sebentar lagi.',
  unsupported: 'Browser ini tidak mendukung deteksi lokasi.',
} as const
type GeoStatus = 'idle' | keyof typeof geoMessages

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
  const [cart, setCart] = useState<CartLine[]>([])
  const [addingId, setAddingId] = useState<number | null>(null)
  const addPending = useRef(false)
  const chips = useRef<HTMLDivElement>(null)
  useDragScroll(chips)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const [now, setNow] = useState(0)
  const query = search.trim()
  const [origin, setOrigin] = useState<Coords | null>(null)
  const [geo, setGeo] = useState<GeoStatus>('idle')
  // Placeholder dipendekkan di layar sempit agar muat di samping pil lokasi.
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)')
    const update = () => setCompact(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  // Guests may browse; login is only required when adding to the cart.
  useEffect(() => {
    void (async () => {
      setToken(customerToken())
      setCart(readCart())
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

  function locate(silent = false) {
    if (!('geolocation' in navigator)) { if (!silent) setGeo('unsupported'); return }
    setGeo('locating')
    navigator.geolocation.getCurrentPosition(
      position => {
        setOrigin({ lat: position.coords.latitude, lng: position.coords.longitude })
        setLocation(NEAR)
        setGeo('idle')
      },
      failure => {
        setGeo(silent ? 'idle' : failure.code === failure.PERMISSION_DENIED ? 'denied' : 'failed')
        setLocation(current => current === NEAR ? '' : current)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  // Kalau izin lokasi sudah pernah diberikan, langsung urutkan dari yang terdekat tanpa bertanya lagi.
  useEffect(() => {
    navigator.permissions?.query({ name: 'geolocation' })
      .then(status => { if (status.state === 'granted') locate(true) })
      .catch(() => {})
  }, [])

  function changeLocation(value: string) {
    if (value === NEAR) { locate(); return }
    setGeo('idle')
    setLocation(value)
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
    try {
      if (customerToken() !== token) throw new Error('Sesi berubah. Coba lagi.')
      await addListing(item)
    } catch (cause) {
      setToast({ id: Date.now(), tone: 'error', title: cause instanceof Error ? cause.message : 'Makanan belum dapat ditambahkan.' })
    } finally {
      setCart(readCart())
      setAddingId(null)
      addPending.current = false
    }
  }

  const nearby = location === NEAR && origin !== null
  function handleRemove(item: MarketplaceListing) {
    try {
      if (customerToken() !== token) throw new Error('Sesi berubah. Coba lagi.')
      removeOne(item.surplusListingId)
    } catch {
      setToast({ id: Date.now(), tone: 'error', title: 'Keranjang belum dapat diperbarui. Coba lagi.' })
    }
    setCart(readCart())
  }

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const quantityOf = new Map(cart.map(line => [line.surplusListingId, line.quantity]))
  const priceOf = new Map(listings.map(item => [item.surplusListingId, item.rescuePrice]))
  // Total hanya ditampilkan bila harga semua item keranjang diketahui dari daftar yang sedang dimuat.
  const cartTotal = cart.every(line => priceOf.has(line.surplusListingId))
    ? cart.reduce((sum, line) => sum + (priceOf.get(line.surplusListingId) ?? 0) * line.quantity, 0)
    : null
  const filtered = Boolean(query || category !== 'All' || (location && !nearby))
  const locations = [...new Set([...listings.map(item => item.restaurant.address), location === NEAR ? '' : location])].filter(Boolean)
  const distances = new Map(origin ? listings.map(item => [item.surplusListingId, distanceKm(origin, item.restaurant)]) : [])
  const distanceOf = (item: MarketplaceListing) => distances.get(item.surplusListingId) ?? null
  const matching = listings.filter(item =>
    (category === 'All' || categoryFor(item.category) === category) &&
    (!location || location === NEAR || item.restaurant.address === location))
  // Mode terdekat: urut dari jarak terkecil; restoran tanpa titik lokasi ditaruh paling akhir.
  const available = nearby
    ? [...matching].sort((a, b) => (distanceOf(a) ?? Infinity) - (distanceOf(b) ?? Infinity))
    : matching
  const missingCoords = nearby && available.some(item => distanceOf(item) === null)
  const featured = filtered || nearby ? [] : endingToday(available, now)
  const remaining = available.filter(item => !featured.includes(item))
  const card = (item: MarketplaceListing) =>
    <ListingCard key={item.surplusListingId} listing={item} now={now} addingId={addingId} onAdd={handleAdd} onRemove={handleRemove} quantity={quantityOf.get(item.surplusListingId) ?? 0} distance={distanceOf(item)} />

  const total = featured.length + remaining.length

  return (
    <div className="customer-app rp-market">
      <CustomerNav cartCount={cartCount} />
      <main className="cs-page rp-market__page">
        <section className="rp-market__top" aria-labelledby="market-title">
          <h1 id="market-title">Cari makanan surplus</h1>
          <div className="rp-market__filters">
            <div className="rp-market__search">
              <label className="rp-market__field">
                <Icon name="search" size={18} />
                <input type="search" aria-label="Cari makanan atau restoran" placeholder={compact ? 'Cari makanan, resto' : 'Cari makanan atau restoran'}
                  value={search} onChange={event => changeSearch(event.target.value)} />
              </label>
              <div className="rp-market__location">
                <Select label="Lokasi restoran" hideLabel value={location} onChange={changeLocation}
                  options={[
                    { value: '', label: 'Semua lokasi' },
                    { value: NEAR, label: geo === 'locating' ? 'Mencari lokasimu…' : 'Terdekat dari saya' },
                    ...locations.map(address => ({ value: address, label: address })),
                  ]}
                  icon={<Icon name="pin" size={18} />} />
              </div>
            </div>
            <div ref={chips} className="rp-market__categories" role="group" aria-label="Kategori makanan">
              {(Object.keys(categories) as Category[]).map(key => (
                <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}>
                  <Icon name={categoryIcons[key]} size={18} />{categories[key]}
                </button>
              ))}
            </div>
            {geo !== 'idle' && <Notice tone={geo === 'locating' ? 'info' : 'warning'} icon={geo === 'locating' ? 'pin' : 'info'} className="rp-market__geo">{geoMessages[geo]}</Notice>}
          </div>
        </section>
        {!loading && !error && featured.length > 0 && <section className="rp-market__results rp-market__ending" aria-labelledby="ending-title">
          <div className="rp-market__results-head">
            <h2 id="ending-title">Segera berakhir</h2>
            <p className="rp-market__deadline"><Icon name="clock" size={16} />Pickup terdekat berakhir {wibTime.format(new Date(featured[0].pickupEnd))} WIB</p>
          </div>
          <div className="rp-market__grid">{featured.map(card)}</div>
        </section>}
        {(loading || error || !featured.length || remaining.length > 0) && <section className="rp-market__results" aria-labelledby="results-title">
          <div className="rp-market__results-head">
            <h2 id="results-title">{filtered ? 'Hasil pencarian' : nearby ? 'Terdekat dari kamu' : featured.length ? 'Penawaran lainnya' : 'Penawaran hari ini'}</h2>
            <div className="rp-market__results-meta">
              {filtered && <button type="button" className="rp-market__reset" onClick={resetFilters}>Reset filter</button>}
              {!loading && !error && <span>{remaining.length} penawaran</span>}
            </div>
          </div>
          {loading ? <StateBlock variant="loading" title="Mencari makanan surplus…" /> :
            error ? <CustomerState tone="error" icon="alert-circle" title="Penawaran belum dapat dimuat"
              text={`${error} Periksa koneksi internet, lalu coba lagi.`}
              action={<button type="button" className="rp-pill" onClick={() => {
                setError('')
                setLoading(true)
                setRetry(value => value + 1)
              }}><Icon name="refresh" size={16} />Muat ulang</button>} /> :
            !total ? <CustomerState icon="bag" title="Belum ada penawaran"
              text={filtered ? 'Coba kata kunci, kategori, atau lokasi lain.' : 'Coba cari di lokasi lain atau cek lagi nanti.'}
              action={filtered && <button type="button" className="rp-pill" onClick={resetFilters}>Reset filter</button>} /> :
            <>
              {missingCoords && <Notice role={null} className="rp-market__geo">Sebagian restoran belum mencantumkan titik lokasi, jadi ditaruh di urutan akhir.</Notice>}
              <div className="rp-market__grid">{remaining.map(card)}</div>
            </>}
        </section>}
      </main>
      {cartCount > 0 && <Link className="rp-cartbar" href="/customer/cart/" aria-label={`Lihat keranjang, ${cartCount} porsi`}>
        <span className="rp-cartbar__icon"><Icon name="bag" size={20} /><b key={cartCount}>{cartCount}</b></span>
        <span className="rp-cartbar__text"><strong>{cartCount} porsi<span className="rp-cartbar__long"> di keranjang</span></strong>{cartTotal !== null && <small>{rupiah(cartTotal)}</small>}</span>
        <span className="rp-cartbar__cta">Lihat keranjang<Icon name="arrow-right" size={16} /></span>
      </Link>}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  )
}
