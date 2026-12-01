'use client'

import { wibTime as time } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { customerRequest, customerToken, readCart, saveCart, type CartLine, type CustomerOrder, type MarketplaceListing } from '../../../lib/customer-api'
import { mediaUrl } from '../../../lib/menu-api'
import { orderError } from '../../../lib/order-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import CustomerNav from '../CustomerNav'
import Icon from '../../ui/Icon'
import Price from '../../ui/Price'
import StateBlock from '../../ui/StateBlock'
import { isMissingListing, isUnavailable } from '../listing/listing-availability'

const money = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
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
        saveCart([])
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
    <div className="cs-page">
      {loading ? <StateBlock variant="loading" title="Memuat keranjang…" />
        : loadError ? <StateBlock variant="error" title="Keranjang belum dapat dimuat."
          text="Periksa koneksi internet, lalu coba lagi."
          action={<button className="rp-btn rp-btn--primary" onClick={() => { setLoading(true); setLoadError(false); setAttempt(value => value + 1) }}>Muat ulang</button>} />
        : order ? <ReservationSuccess order={order} warning={error} />
        : <>
          {(first || notices.length > 0) && <header className="cs-header">
            <h1>Keranjang Belanja</h1>
            <div className="cart-toolbar"><Link className="cs-back" href="/customer/">Kembali ke marketplace</Link>
              {first && <button disabled={busy} onClick={() => { updateCart([]); setNote('') }}>Kosongkan</button>}
            </div>
          </header>}
          {notices.map(notice => <div className="cart-banner" role="status" key={notice}><Icon name="alert-circle" />{notice}</div>)}
          {error && <div className="cart-banner cart-banner--error" role="alert"><Icon name="alert-circle" />{error}</div>}
          {!first ? <StateBlock variant="empty" title="Keranjang masih kosong" text="Pilih makanan surplus, lalu tambahkan ke keranjang."
            action={<Link className="rp-btn rp-btn--primary" href="/customer/">Cari makanan</Link>} />
            : <div className="cs-grid-2">
              <div className="cart-main" aria-busy={busy}>
                <section className="cs-card">
                  <h2>{first.restaurant.name}</h2>
                  <p>Keranjang hanya berisi makanan dari satu restoran.</p>
                  {items.map(({ listing, quantity, surplusListingId }) => <article className="cart-line" key={surplusListingId}>
                    <div className="cart-menu">
                      <div className="cart-photo"><Image src={listing.photos[0] ? mediaUrl(listing.photos[0]) : '/menu/veggie.jpg'} alt="" fill sizes="104px" unoptimized /></div>
                      <div><h3>{listing.menuName}</h3><p>{money.format(listing.rescuePrice)} / porsi</p></div>
                    </div>
                    <div className="cart-row">
                      <div className="cart-quantity">
                        <button disabled={busy || quantity <= 1} aria-label={`Kurangi ${listing.menuName}`} onClick={() => update(surplusListingId, quantity - 1)}><Icon name="minus" /></button>
                        <output aria-label={`Jumlah porsi ${listing.menuName}`}>{quantity}</output>
                        <button disabled={busy || quantity >= listing.availableQuantity} aria-label={`Tambah ${listing.menuName}`} onClick={() => update(surplusListingId, quantity + 1)}><Icon name="plus" /></button>
                      </div>
                      <button className="cart-remove" disabled={busy} aria-label={`Hapus ${listing.menuName}`} onClick={() => update(surplusListingId, 0)}>Hapus</button>
                    </div>
                    <div className="cart-row"><small>Subtotal item</small><Price amount={listing.rescuePrice * quantity} /></div>
                  </article>)}
                </section>
                <section className="cs-card cart-location">
                  <h2>Ambil di Tempat</h2>
                  <h3>{first.restaurant.name}</h3>
                  {first.restaurant.address && <p>{first.restaurant.address}</p>}
                  {pickupWindow ? <p>Pesanan wajib diambil langsung di restoran pukul {pickupWindow} sebelum operasional tutup.</p>
                    : <p>Jadwal pickup item tidak beririsan.</p>}
                  <small>Ikuti jadwal pickup yang sama untuk semua item dalam pesanan.</small>
                </section>
                <div className="cart-note">
                  <label htmlFor="restaurant-note">Catatan untuk restoran (opsional)</label>
                  <textarea id="restaurant-note" value={note} maxLength={120} disabled={busy} aria-describedby="cart-note-count" onChange={event => setNote(event.target.value)} placeholder="Saus dipisah, bawa wadah sendiri…" />
                  <small id="cart-note-count">{note.length}/120 karakter</small>
                </div>
              </div>
              <aside className="cs-card cart-summary">
                <h2>Ringkasan reservasi</h2>
                <dl>
                  <div className="cart-row"><dt>Subtotal</dt><dd><Price amount={total} /></dd></div>
                  <div className="cart-row"><dt>Biaya layanan</dt><dd className="cart-free">GRATIS</dd></div>
                  <div className="cart-total"><dt>Total pembayaran</dt><dd><Price amount={total} /></dd></div>
                </dl>
                <p>Informasi pembayaran QRIS belum tersedia. Pembayaran dilakukan di restoran.</p>
                <button className="rp-btn rp-btn--primary rp-btn--block" disabled={busy} onClick={() => void checkout()}>{busy ? 'Memproses…' : 'Konfirmasi Reservasi'}</button>
                <small>Dengan reservasi, kamu mengambil makanan sendiri sesuai jadwal pickup.</small>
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
    {warning && <div className="cart-banner cart-banner--error" role="alert"><Icon name="alert-circle" />{warning}</div>}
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
