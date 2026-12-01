'use client'

import { wibTime as pickupTime } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { customerToken, publicRequest, readCart, saveCart, type MarketplaceListing } from '../../../lib/customer-api'
import { mediaUrl } from '../../../lib/menu-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import CustomerNav from '../CustomerNav'
import Icon from '../../ui/Icon'
import Price from '../../ui/Price'
import FavoriteButton from '../../ui/FavoriteButton'
import StateBlock from '../../ui/StateBlock'
import { isMissingListing, isUnavailable } from './listing-availability'


export default function ListingDetail() {
  const router = useRouter()
  const [listing, setListing] = useState<MarketplaceListing | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [cartCount, setCartCount] = useState(0)
  const [adding, setAdding] = useState(false)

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
    setError('')
    setMessage('')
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
      if (line) line.quantity += count
      else cart.push({ surplusListingId: fresh.surplusListingId, quantity: count })
      saveCart(cart)
      setCartCount(cart.reduce((sum, item) => sum + item.quantity, 0))
      setMessage(`${count} porsi berhasil ditambahkan.`)
    } catch (cause) {
      setError(isMissingListing(cause)
        ? 'Keranjang berisi listing yang sudah tidak tersedia. Buka keranjang untuk memperbaruinya.'
        : 'Makanan belum dapat ditambahkan. Coba lagi.')
    } finally {
      setAdding(false)
    }
  }

  async function share() {
    setMessage('')
    setError('')
    try {
      if (navigator.share) await navigator.share({ title: listing?.menuName, url: window.location.href })
      else {
        await navigator.clipboard.writeText(window.location.href)
        setMessage('Tautan disalin.')
      }
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError('Tautan belum dapat dibagikan.')
    }
  }

  return <main className="customer-app listing-detail">
    <CustomerNav cartCount={cartCount} />
    <div className="cs-page">
      {loading ? <StateBlock variant="loading" title="Memuat detail listing…" />
        : loadError ? <StateBlock variant="error" title="Detail listing belum dapat dimuat."
          text="Periksa koneksi internet, lalu coba lagi."
          action={<button className="rp-btn rp-btn--primary" onClick={() => { setLoading(true); setLoadError(false); setAttempt(value => value + 1) }}>Muat ulang</button>} />
        : !listing || isUnavailable(listing) ? <StateBlock variant="empty" title="Listing tidak tersedia"
          text="Listing sudah habis atau waktu pickup berakhir."
          action={<Link className="rp-btn rp-btn--primary" href="/customer/">Kembali ke marketplace</Link>} />
        : <>
          <div className="listing-toolbar">
            <Link className="cs-back" href="/customer/">Kembali</Link>
            <button type="button" className="favorite-button" onClick={() => void share()}><Icon name="share" size={16} />Bagikan</button>
            <FavoriteButton id={listing.surplusListingId} />
          </div>
          {error && <div className="listing-banner listing-banner--error" role="alert"><Icon name="alert-circle" />{error}</div>}
          {message && <div className="listing-banner" role="status"><Icon name="check-circle" />{message}</div>}
          <div className="cs-grid-2">
            <div className="listing-main">
              <div className="listing-photo">
                <Image src={listing.photos[0] ? mediaUrl(listing.photos[0]) : '/menu/veggie.jpg'} alt={listing.menuName} fill sizes="(max-width: 760px) 100vw, 70vw" unoptimized />
              </div>
              {listing.photos.length > 1 && <div className="listing-extra-photos">
                {listing.photos.slice(1, 3).map((photo, index) => <div className="listing-photo" key={index}>
                  <Image src={mediaUrl(photo)} alt={`${listing.menuName}, foto ${index + 2}`} fill sizes="(max-width: 760px) 50vw, 35vw" unoptimized />
                </div>)}
              </div>}
              <header className="cs-header listing-title">
                <strong>{listing.restaurant.name}</strong>
                <h1>{listing.menuName}</h1>
                <p>{listing.category} · Tersisa {listing.availableQuantity} porsi</p>
                <Price amount={listing.rescuePrice} original={listing.normalPrice} />
              </header>
              <section className="cs-card listing-pickup">
                <h2>Jadwal pickup</h2>
                <strong>{pickupTime.format(new Date(listing.pickupStart))}–{pickupTime.format(new Date(listing.pickupEnd))} WIB</strong>
                <p>Ambil sebelum pukul {pickupTime.format(new Date(listing.pickupEnd))} WIB.</p>
              </section>
              <section>
                <h2>Tentang makanan ini</h2>
                <p>{listing.description}</p>
                <h3>Mengapa surplus?</h3>
                <p>Makanan surplus masih layak dikonsumsi dan ditawarkan agar tidak terbuang.</p>
              </section>
              <section>
                <h2>Alergen &amp; preferensi diet</h2>
                {[listing.allergens, listing.dietTags].map((tags, group) => tags.length > 0 && <ul className="listing-tags" key={group}>
                  {tags.map(tag => <li key={tag}>{tag}</li>)}
                </ul>)}
                {listing.allergenNote?.trim() && <p>{listing.allergenNote}</p>}
                <p>{listing.allergens.length || listing.allergenNote?.trim()
                  ? 'Informasi alergen dan diet diberikan oleh restoran.'
                  : 'Informasi alergen belum dicantumkan. Konfirmasi ke restoran sebelum memesan.'}</p>
              </section>
              <section className="cs-card listing-location">
                <h2>Ambil di {listing.restaurant.name}</h2>
                {listing.restaurant.address && <p>{listing.restaurant.address}</p>}
                {(listing.restaurant.latitude != null && listing.restaurant.longitude != null || listing.restaurant.address) && <iframe title={`Peta lokasi ${listing.restaurant.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://maps.google.com/maps?q=${encodeURIComponent(listing.restaurant.latitude != null && listing.restaurant.longitude != null ? `${listing.restaurant.latitude},${listing.restaurant.longitude}` : listing.restaurant.address || "")}&output=embed`} style={{ width: "100%", height: 200, border: 0 }} />}
                {listing.restaurant.logoUrl && <div className="listing-photo">
                  <Image src={mediaUrl(listing.restaurant.logoUrl)} alt="" fill sizes="(max-width: 760px) 100vw, 70vw" unoptimized />
                </div>}
                {listing.pickupDirections && <p>{listing.pickupDirections}</p>}
                {listing.pickupInstructions && <p><strong>Instruksi pickup:</strong> {listing.pickupInstructions}</p>}
                {listing.restaurant.address && <a className="rp-btn rp-btn--secondary" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(listing.restaurant.address)}`} target="_blank" rel="noreferrer">Buka Peta</a>}
              </section>
            </div>
            <aside className="cs-card listing-purchase" aria-busy={adding}>
              <h2>Pilih jumlah porsi</h2>
              <p>Tersedia {listing.availableQuantity} porsi</p>
              <div className="listing-quantity">
                <button type="button" aria-label="Kurangi jumlah" disabled={adding || quantity <= 1} onClick={() => setQuantity(value => value - 1)}><Icon name="minus" /></button>
                <output aria-label="Jumlah porsi">{quantity}</output>
                <button type="button" aria-label="Tambah jumlah" disabled={adding || quantity >= listing.availableQuantity} onClick={() => setQuantity(value => value + 1)}><Icon name="plus" /></button>
              </div>
              <div aria-live="polite"><p>Total</p><Price amount={listing.rescuePrice * quantity} /></div>
              <button className="rp-btn rp-btn--primary rp-btn--block" disabled={adding} onClick={() => void addToCart()}>{adding ? 'Menambahkan…' : token ? 'Tambah ke Keranjang' : 'Masuk untuk memesan'}</button>
              <Link className="cs-back" href="/customer/cart/">Keranjang ({cartCount} porsi)</Link>
              <p>Ambil sendiri. Pembayaran di restoran.</p>
            </aside>
          </div>
        </>}
    </div>
  </main>
}
