'use client'

import { wibTime as pickupTime, rupiah } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { customerToken, publicRequest, readCart, saveCart, type MarketplaceListing } from '../../../lib/customer-api'
import { mediaUrl } from '../../../lib/menu-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import CustomerNav from '../CustomerNav'
import Icon from '../../ui/Icon'
import BackLink from '../../ui/BackLink'
import Badge from '../../ui/Badge'
import Notice from '../../ui/Notice'
import Stepper from '../../ui/Stepper'
import FavoriteButton from '../../ui/FavoriteButton'
import StateBlock from '../../ui/StateBlock'
import Toast, { type ToastMessage } from '../../ui/Toast'
import CustomerState from '../CustomerState'
import { isMissingListing, isUnavailable } from './listing-availability'
import OsmMap from '../OsmMap'

const FEEDBACK_MS = 2400



export default function ListingDetail() {
  const router = useRouter()
  const [listing, setListing] = useState<MarketplaceListing | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const [feedback, setFeedback] = useState<'added' | 'copied' | null>(null)
  const [cartCount, setCartCount] = useState(0)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(null), FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const setError = (title: string) => setToast({ id: Date.now(), tone: 'error', title })

  useEffect(() => {
    let cancelled = false
    // Guests may view the listing; login is only required to add it to the cart.
    void (async () => {
      setToken(customerToken())
      setCartCount(readCart().reduce((sum, item) => sum + item.quantity, 0))
      const listingId = Number(new URLSearchParams(window.location.search).get('id'))
      if (!Number.isSafeInteger(listingId) || listingId < 1) { setLoading(false); return }
      try {
        const item = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${listingId}`)
        if (!cancelled) setListing(item)
      } catch (cause) {
        if (!cancelled) setLoadError(!isMissingListing(cause))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [attempt])

  async function addToCart() {
    if (!listing || adding || isUnavailable(listing)) return
    if (!token) {
      router.push(loginUrl(`/customer/listing/?id=${listing.surplusListingId}`))
      return
    }
    setAdding(true)
    setToast(null)
    try {
      const first = readCart()[0]
      const fresh = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${listing.surplusListingId}`).catch(cause => {
        if (isMissingListing(cause)) return null
        throw cause
      })
      if (!fresh || isUnavailable(fresh)) {
        setListing(fresh)
        return
      }
      if (first && first.surplusListingId !== fresh.surplusListingId) {
        const existing = await publicRequest<MarketplaceListing>(`/api/marketplace/listings/${first.surplusListingId}`)
        if (existing.restaurant.restaurantId !== fresh.restaurant.restaurantId) {
          setError('Keranjang hanya dapat berisi makanan dari satu restoran. Kosongkan keranjang terlebih dahulu.')
          return
        }
      }
      if (customerToken() !== token) throw new Error('Sesi berubah. Coba lagi.')
      const cart = readCart()
      if (cart.length && cart[0].surplusListingId !== (first?.surplusListingId ?? fresh.surplusListingId)) {
        setError('Keranjang telah diperbarui. Coba lagi.')
        return
      }
      const line = cart.find(item => item.surplusListingId === fresh.surplusListingId)
      const count = Math.min(quantity, fresh.availableQuantity - (line?.quantity ?? 0))
      setListing(fresh)
      setQuantity(Math.min(quantity, fresh.availableQuantity))
      if (count <= 0) {
        setError('Jumlah porsi di keranjang sudah mencapai stok yang tersedia.')
        return
      }
      const next = line
        ? cart.map(item => item === line ? { ...item, quantity: item.quantity + count } : item)
        : [...cart, { surplusListingId: fresh.surplusListingId, quantity: count }]
      saveCart(next)
      setCartCount(next.reduce((sum, item) => sum + item.quantity, 0))
      setFeedback('added')
    } catch (cause) {
      setError(isMissingListing(cause)
        ? 'Keranjang berisi listing yang sudah tidak tersedia. Buka keranjang untuk memperbaruinya.'
        : 'Makanan belum dapat ditambahkan. Coba lagi.')
    } finally {
      setAdding(false)
    }
  }

  async function share() {
    setToast(null)
    try {
      if (navigator.share) await navigator.share({ title: listing?.menuName, url: window.location.href })
      else {
        await navigator.clipboard.writeText(window.location.href)
        setFeedback('copied')
      }
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError('Tautan belum dapat dibagikan.')
    }
  }

  return <main className="customer-app listing-detail">
    <CustomerNav cartCount={cartCount} />
    <div className="cs-page ld-page">
      {loading ? <StateBlock variant="loading" title="Memuat detail menu…" />
        : loadError ? <CustomerState tone="error" icon="alert-circle" title="Detail menu belum dapat dimuat"
          text="Periksa koneksi internet, lalu coba lagi."
          action={<button type="button" className="rp-pill" onClick={() => { setLoading(true); setLoadError(false); setAttempt(value => value + 1) }}><Icon name="refresh" size={16} />Muat ulang</button>} />
        : !listing || isUnavailable(listing) ? <CustomerState icon="utensils" title="Menu tidak tersedia"
          text="Porsinya sudah habis atau waktu pengambilan sudah berakhir."
          action={<Link className="rp-pill" href="/customer/">Kembali ke marketplace<Icon name="arrow-right" size={16} /></Link>} />
        : <ListingView listing={listing} quantity={quantity} setQuantity={setQuantity} adding={adding} signedIn={Boolean(token)}
          cartCount={cartCount} feedback={feedback} onAdd={() => void addToCart()} onShare={() => void share()} />}
    </div>
    <Toast toast={toast} onClose={closeToast} />
  </main>
}

type ListingViewProps = {
  listing: MarketplaceListing
  quantity: number
  setQuantity: (update: (value: number) => number) => void
  adding: boolean
  signedIn: boolean
  cartCount: number
  feedback: 'added' | 'copied' | null
  onAdd: () => void
  onShare: () => void
}

function ListingView({ listing, quantity, setQuantity, adding, signedIn, cartCount, feedback, onAdd, onShare }: ListingViewProps) {
  const { restaurant } = listing
  const hasPoint = restaurant.latitude != null && restaurant.longitude != null
  const mapQuery = hasPoint ? `${restaurant.latitude},${restaurant.longitude}` : restaurant.address
  const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
  const discount = listing.normalPrice > listing.rescuePrice && listing.normalPrice > 0
    ? Math.round((1 - listing.rescuePrice / listing.normalPrice) * 100) : 0
  const tags = [...listing.allergens, ...listing.dietTags]
  const allergenNote = listing.allergenNote?.trim()

  return <>
    <div className="ld-toolbar">
      <BackLink href="/customer/" label="Kembali ke marketplace" short="Kembali" className="ld-back" />
      <button type="button" className="ld-chip" aria-label="Bagikan" onClick={onShare}><Icon name={feedback === 'copied' ? 'check' : 'share'} size={16} /><span>{feedback === 'copied' ? 'Tautan disalin' : 'Bagikan'}</span></button>
      <FavoriteButton id={listing.surplusListingId} />
    </div>

    <div className="ld-layout">
      <div className="ld-intro">
        <div className="ld-photo">
          {listing.photos[0] ? <Image src={mediaUrl(listing.photos[0])} alt={listing.menuName} fill priority sizes="(max-width: 760px) 100vw, 776px" unoptimized /> : <span className="rp-photo-placeholder" role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}
        </div>
        {listing.photos.length > 1 && <div className="ld-thumbs">
          {listing.photos.slice(1, 4).map((photo, index) => <div className="ld-photo" key={photo}>
            <Image src={mediaUrl(photo)} alt={`${listing.menuName}, foto ${index + 2}`} fill sizes="(max-width: 760px) 33vw, 240px" unoptimized />
          </div>)}
        </div>}
        <header className="ld-title">
          <Link className="ld-restaurant" href={`/customer/restaurant/?id=${restaurant.restaurantId}`}>{restaurant.name}</Link>
          <h1>{listing.menuName}</h1>
          <p>{listing.category} · Tersisa {listing.availableQuantity} porsi</p>
          <div className="ld-price">
            <strong>{rupiah(listing.rescuePrice)}</strong>
            {discount > 0 && <><del>{rupiah(listing.normalPrice)}</del><Badge tone="discount">Hemat {discount}%</Badge></>}
          </div>
        </header>
      </div>

      <aside className="rp-panel ld-buy" aria-busy={adding} aria-label="Pesan menu ini">
        <div className="ld-pickup">
          <Icon name="calendar" size={20} />
          <div><span>Jadwal pengambilan</span><strong>{pickupTime.format(new Date(listing.pickupStart))}–{pickupTime.format(new Date(listing.pickupEnd))} WIB</strong></div>
        </div>
        <div className="ld-qty">
          <div><strong id="ld-qty-label">Jumlah porsi</strong><span>Tersedia {listing.availableQuantity} porsi</span></div>
          <Stepper value={quantity} max={listing.availableQuantity} labelledBy="ld-qty-label" disabled={adding}
            onDecrease={() => setQuantity(value => value - 1)} onIncrease={() => setQuantity(value => value + 1)} />
        </div>
        <div className="ld-total" aria-live="polite"><span>Total</span><strong>{rupiah(listing.rescuePrice * quantity)}</strong></div>
        <button type="button" className="ld-add" disabled={adding} onClick={onAdd}>
          <Icon name={feedback === 'added' ? 'check' : 'bag'} size={18} />
          {adding ? 'Menambahkan…' : feedback === 'added' ? 'Ditambahkan ke keranjang' : signedIn ? 'Tambah ke keranjang' : 'Masuk untuk memesan'}
        </button>
        <Link className="ld-cart" href="/customer/cart/">Keranjang ({cartCount} porsi)</Link>
        <p className="ld-note">Ambil sendiri dan bayar di restoran.</p>
      </aside>

      <div className="ld-info">
        <section className="ld-section" aria-labelledby="ld-about">
          <h2 id="ld-about">Tentang makanan ini</h2>
          {listing.description && <p>{listing.description}</p>}
          <Notice tone="note" role={null} title={<>Alergen &amp; preferensi diet</>} className="ld-allergen">
            {tags.length > 0 && <ul>{tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
            {allergenNote && <p>{allergenNote}</p>}
            <p>{tags.length || allergenNote
              ? 'Informasi diberikan oleh restoran.'
              : 'Informasi alergen belum tersedia. Konfirmasi ke restoran sebelum memesan.'}</p>
          </Notice>
        </section>

        <section className="ld-section" aria-labelledby="ld-location">
          <h2 id="ld-location">Lokasi pengambilan</h2>
          <div className="ld-place">
            {restaurant.logoUrl && <span className="ld-logo"><Image src={mediaUrl(restaurant.logoUrl)} alt="" fill sizes="32px" unoptimized /></span>}
            <div><strong>{restaurant.name}</strong>{restaurant.address && <p>{restaurant.address}</p>}</div>
          </div>
          {hasPoint && <>
            <OsmMap lat={restaurant.latitude!} lon={restaurant.longitude!} label={`Lokasi ${restaurant.name}`} href={mapHref} />
            <small className="osm-map-credit">© OpenStreetMap contributors</small>
          </>}
          {listing.pickupDirections && <p>{listing.pickupDirections}</p>}
          {listing.pickupInstructions && <p><strong>Instruksi pengambilan:</strong> {listing.pickupInstructions}</p>}
          {mapQuery && <a className="osm-map-link" href={mapHref} target="_blank" rel="noreferrer"><Icon name="pin" size={16} />Buka peta</a>}
        </section>
      </div>
    </div>
  </>
}
