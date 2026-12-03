'use client'

import { wibTime as time, rupiah } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { cartStorageKey, customerRequest, customerToken, readCart, saveCart, type CartLine, type CustomerOrder, type MarketplaceListing } from '../../../lib/customer-api'
import { mediaUrl } from '../../../lib/menu-api'
import { orderError } from '../../../lib/order-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import CustomerNav from '../CustomerNav'
import CustomerState from '../CustomerState'
import Icon from '../../ui/Icon'
import Notice from '../../ui/Notice'
import Stepper from '../../ui/Stepper'
import Price from '../../ui/Price'
import StateBlock from '../../ui/StateBlock'
import { isMissingListing, isUnavailable } from '../listing/listing-availability'

type CartItem = CartLine & { listing: MarketplaceListing }

export default function CustomerCart() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [items, setItems] = useState<CartItem[]>([])
  const [storedCount, setStoredCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notices, setNotices] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [order, setOrder] = useState<CustomerOrder | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const value = customerToken()
      if (!value) { router.replace(loginUrl('/customer/cart/')); return }
      setToken(value)
      const cart = readCart()
      setStoredCount(cart.reduce((sum, item) => sum + item.quantity, 0))
      try {
        const rows = await Promise.all(cart.map(async line => {
          try {
            const listing = await customerRequest<MarketplaceListing>(`/api/marketplace/listings/${line.surplusListingId}`, value)
            return isUnavailable(listing) ? null : { ...line, listing, quantity: Math.min(line.quantity, listing.availableQuantity) }
          } catch (cause) {
            if (isMissingListing(cause)) return null
            throw cause
          }
        }))
        if (cancelled) return
        const available = rows.filter(row => row !== null)
        const restaurantId = available[0]?.listing.restaurant.restaurantId
        const valid = available.filter(row => row.listing.restaurant.restaurantId === restaurantId)
        if (valid.length !== cart.length || valid.some((row, index) => row.quantity !== cart[index].quantity)) {
          saveCart(valid.map(({ surplusListingId, quantity }) => ({ surplusListingId, quantity })))
        }
        const messages: string[] = []
        if (available.length !== rows.length) messages.push('Beberapa listing sudah tidak tersedia dan dihapus dari keranjang.')
        if (valid.length !== available.length) messages.push('Keranjang hanya dapat berisi makanan dari satu restoran. Item restoran lain telah dihapus.')
        setNotices(messages)
        setItems(valid)
      } catch {
        if (!cancelled) setLoadError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [router, attempt])

  const total = items.reduce((sum, item) => sum + item.listing.rescuePrice * item.quantity, 0)
  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0)
  const first = items[0]?.listing
  const pickupStart = Math.max(...items.map(item => Date.parse(item.listing.pickupStart)))
  const pickupEnd = Math.min(...items.map(item => Date.parse(item.listing.pickupEnd)))
  const pickupWindow = first && pickupStart < pickupEnd ? `${time.format(pickupStart)}–${time.format(pickupEnd)} WIB` : ''

  function updateCart(next: CartItem[]) {
    try {
      if (customerToken() !== token) throw new Error('Sesi berubah. Coba lagi.')
      saveCart(next.map(({ surplusListingId, quantity }) => ({ surplusListingId, quantity })))
      setItems(next)
      setError('')
    } catch {
      setError('Keranjang belum dapat diperbarui. Coba lagi.')
    }
  }

  function update(lineId: number, quantity: number) {
    updateCart(items.map(item => item.surplusListingId === lineId
      ? { ...item, quantity: Math.max(0, Math.min(item.listing.availableQuantity, quantity)) }
      : item).filter(item => item.quantity > 0))
  }

  async function checkout() {
    if (!token || !items.length || busy) return
    const key = cartStorageKey()
    if (!key || customerToken() !== token) {
      setError('Sesi berubah. Muat ulang keranjang.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await customerRequest<CustomerOrder>('/api/customer/orders', token, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantNote: note, items: items.map(({ surplusListingId, quantity }) => ({ surplusListingId, quantity })) }),
      })
      setOrder(result)
      setItems([])
      try {
        saveCart([], key)
      } catch {
        setError('Reservasi berhasil, tetapi keranjang di perangkat ini belum dapat dikosongkan.')
      }
    } catch (cause) {
      const message = orderError(cause)
      setError(message === 'Listing is unavailable or has insufficient stock.' || message === 'Invalid order data.'
        ? 'Pesanan belum dapat dibuat. Periksa lagi stok dan jendela pickup.'
        : message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="customer-app reservation-cart">
    <CustomerNav cartCount={loading || loadError ? storedCount : cartCount} active="cart" />
    <div className="cs-page cart-page">
      {loading ? <StateBlock variant="loading" title="Memuat keranjang…" />
        : loadError ? <>
          <header className="cart-head"><h1>Keranjang</h1></header>
          <CustomerState tone="error" icon="alert-circle" className="cart-empty" title="Keranjang belum dapat dimuat"
            text="Periksa koneksi internet, lalu coba lagi."
            action={<button type="button" className="rp-pill" onClick={() => { setLoading(true); setLoadError(false); setAttempt(value => value + 1) }}><Icon name="refresh" size={16} />Muat ulang</button>} />
        </>
        : order ? <ReservationSuccess order={order} warning={error} />
        : <>
          <header className="cart-head">
            <h1>Keranjang</h1>
            {first && <p>{cartCount} porsi</p>}
          </header>
          {notices.map(notice => <Notice tone="warning" key={notice}>{notice}</Notice>)}
          {error && <Notice tone="error">{error}</Notice>}
          {!first ? <CustomerState icon="bag" className="cart-empty" title="Keranjang masih kosong"
            text="Pilih makanan surplus dari marketplace, lalu tambahkan ke keranjang."
            action={<Link className="rp-pill" href="/customer/">Cari makanan<Icon name="arrow-right" size={16} /></Link>} />
            : <div className="cart-layout">
              <section className="cart-list" aria-busy={busy} aria-labelledby="cart-restaurant">
                <div className="cart-list__head">
                  <h2 id="cart-restaurant">{first.restaurant.name}</h2>
                  <p className="cart-list__pickup"><Icon name="pin" size={17} />
                    {pickupWindow ? `Ambil di restoran · ${pickupWindow}` : 'Jadwal pickup item tidak beririsan'}</p>
                </div>
                <ul className="cart-items">
                  {items.map(({ listing, quantity, surplusListingId }) => <li className="cart-item" key={surplusListingId}>
                    <div className="cart-item__photo">{listing.photos[0] ? <Image src={mediaUrl(listing.photos[0])} alt="" fill sizes="82px" unoptimized /> : <span className="rp-photo-placeholder" role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}</div>
                    <div className="cart-item__info">
                      <h3>{listing.menuName}</h3>
                      <p>{rupiah(listing.rescuePrice)}{quantity > 1 && <span> · {rupiah(listing.rescuePrice * quantity)}</span>}</p>
                    </div>
                    <Stepper tone="plain" value={quantity} max={listing.availableQuantity} itemName={listing.menuName} label={`Jumlah porsi ${listing.menuName}`}
                      disabled={busy} onDecrease={() => update(surplusListingId, quantity - 1)} onIncrease={() => update(surplusListingId, quantity + 1)} />
                    <button type="button" className="cart-item__remove" disabled={busy} aria-label={`Hapus ${listing.menuName}`} onClick={() => update(surplusListingId, 0)}><Icon name="trash" size={17} /></button>
                  </li>)}
                </ul>
                <div className="cart-note">
                  <label htmlFor="restaurant-note">Catatan untuk restoran <span>(opsional)</span></label>
                  <textarea id="restaurant-note" className="rp-input" value={note} maxLength={120} disabled={busy} aria-describedby="cart-note-count" onChange={event => setNote(event.target.value)} placeholder="Misalnya: saus dipisah, bawa wadah sendiri" />
                  <small id="cart-note-count">{note.length}/120</small>
                </div>
              </section>
              <aside className="cart-summary" aria-labelledby="cart-summary-title">
                <h2 id="cart-summary-title">Ringkasan pesanan</h2>
                <dl>
                  <div><dt>Subtotal ({cartCount} porsi)</dt><dd>{rupiah(total)}</dd></div>
                  <div className="cart-summary__total"><dt>Total</dt><dd>{rupiah(total)}</dd></div>
                </dl>
                <button type="button" className="cart-pill cart-pill--block" disabled={busy} onClick={() => void checkout()}>
                  {busy ? 'Memproses…' : 'Konfirmasi pesanan'}{!busy && <Icon name="arrow-right" size={16} />}
                </button>
                <p>Bayar di restoran saat mengambil. Tanpa biaya layanan.</p>
              </aside>
            </div>}
        </>}
    </div>
  </main>
}

function ReservationSuccess({ order, warning }: { order: CustomerOrder; warning: string }) {
  const restaurant = order.restaurant?.name || order.restaurantName
  const address = order.restaurant?.address
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0)
  const code = order.status === 'Completed' || order.status === 'Cancelled' ? null : order.pickupCode
  const pickup = order.pickupStart && order.pickupEnd
    ? `${time.format(new Date(order.pickupStart))}–${time.format(new Date(order.pickupEnd))} WIB`
    : order.estimatedPickupAt && `${time.format(new Date(order.estimatedPickupAt))} WIB`

  return <div className="cart-success">
    <header className="cs-header">
      <h1>Pesanan Berhasil</h1>
      <p className="cs-lead" role="status">Makananmu sudah dipesan!</p>
    </header>
    {warning && <Notice tone="error">{warning}</Notice>}
    {code && <>
      <section className="cs-card cs-card--dark">
        <h2>Kode Pickup</h2>
        <strong className="cart-code">{code.match(/.{1,4}/g)?.join(' ')}</strong>
        <small>{code.length} karakter · Dibaca per 4 karakter</small>
        {pickup && <p className="cart-pickup-time"><Icon name="clock" size={16} />{pickup}</p>}
        <p>Ambil sendiri{restaurant ? ` di ${restaurant}` : ''}. Pembayaran dilakukan di restoran.</p>
      </section>
      <p>Tunjukkan kode pickup ini ke staf restoran saat mengambil makanan.</p>
    </>}
    <section className="cs-card">
      <h2>Pesanan #{order.orderId} · {count} porsi</h2>
      {restaurant && <p>{restaurant}{address && ` · ${address}`}</p>}
      <Price amount={order.totalAmount} />
      <small>Biaya layanan gratis. Pembayaran di restoran.</small>
    </section>
    <Link className="rp-btn rp-btn--primary rp-btn--block" href={`/customer/order/?id=${order.orderId}`}>Lihat Status Pesanan</Link>
    <Link className="rp-btn rp-btn--secondary rp-btn--block" href="/customer/">Jelajahi makanan lain</Link>
  </div>
}
