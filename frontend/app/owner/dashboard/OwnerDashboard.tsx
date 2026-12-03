'use client'

import { wibTime as timeLabel, orderNumber } from '../../../lib/format'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SurplusListing } from '../../../lib/listing-api'
import { mediaUrl, ownerRequest, type Production } from '../../../lib/menu-api'
import { orderDate, type OwnerOrder } from '../../../lib/order-api'
import type { Session } from '../../../lib/session'
import Icon from '../../ui/Icon'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import OwnerRecommendations from '../OwnerRecommendations'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const shortcuts = [
  ['/owner/menu/', 'utensils', 'Menu dan produksi', 'Catat produksi harian'],
  ['/owner/listings/', 'box', 'Listing surplus', 'Terbitkan sisa produksi'],
  ['/owner/orders/', 'receipt', 'Pesanan dan pickup', 'Verifikasi kode pickup'],
  ['/owner/settings/', 'settings', 'Pengaturan', 'Profil dan jam buka'],
] as const
const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' })
const dateLabel = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long' })
const pickupTime = (order: OwnerOrder) => order.estimatedPickupAt ?? order.pickupStart ?? ''
type Summary = { active: number; pending: number; surplus: number; pickup?: OwnerOrder; overdue: boolean; date: string }

export default function OwnerDashboard({ session }: { session: Session | null }) {
  const { restaurant, status, refresh } = useOwnerRestaurant()
  const [summary, setSummary] = useState<Summary>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!session || status !== 'ready') return
    if (!restaurant) { void Promise.resolve().then(() => setLoading(false)); return }
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const token = session.token
    async function load() {
      try {
        const store = restaurant!
        const now = new Date()
        const base = `/api/owner/restaurants/${store.restaurantId}`
        const [listings, orders, production] = await Promise.all([
          ownerRequest<SurplusListing[]>(`${base}/listings`, token, options),
          ownerRequest<OwnerOrder[]>('/api/owner/orders', token, options),
          ownerRequest<Production[]>(`${base}/production?date=${dateKey.format(now)}`, token, options),
        ])
        if (options.signal.aborted) return
        const isThisRestaurant = (order: OwnerOrder) => order.restaurantId !== undefined
          ? order.restaurantId === store.restaurantId
          : order.restaurantName === store.name && (!order.restaurant || !store.address || order.restaurant.address === store.address)
        const pending = orders.filter((order) => order.status === 'Pending' && isThisRestaurant(order))
        const scheduled = pending.filter((order) => Number.isFinite(Date.parse(pickupTime(order))))
          .sort((a, b) => Date.parse(pickupTime(a)) - Date.parse(pickupTime(b)))
        // Prefer the earliest pickup whose window has not ended; fall back to the oldest overdue one.
        const stillOpen = (order: OwnerOrder) => Date.parse(order.pickupEnd ?? pickupTime(order)) >= Date.now()
        const pickup = scheduled.find(stillOpen) ?? scheduled[0]
        setSummary({
          active: listings.filter((listing) => listing.status === 'Active').length,
          pending: pending.length,
          surplus: production.reduce((sum, record) => sum + record.surplusQuantity, 0),
          pickup,
          overdue: pickup ? !stillOpen(pickup) : false,
          date: dateLabel.format(now),
        })
      } catch {
        if (!options.signal.aborted) setError(true)
      } finally {
        if (!options.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [session, attempt, status, restaurant])

  const pickup = summary?.pickup
  const pickupRange = pickup?.pickupStart && pickup.pickupEnd
    ? `${timeLabel.format(new Date(pickup.pickupStart))}–${timeLabel.format(new Date(pickup.pickupEnd))}`
    : null
  const pickupDay = pickup && (pickup.pickupStart ? dateLabel.format(new Date(pickup.pickupStart)) : orderDate(pickupTime(pickup)))
  const portions = pickup?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0
  const stats = summary && [
    ['Listing aktif', summary.active, 'listing'],
    ['Menunggu pickup', summary.pending, 'pesanan'],
    ['Surplus tercatat hari ini', summary.surplus, 'porsi'],
  ] as const
  const ready = !loading && !error && status === 'ready'
  const overdue = summary?.overdue ?? false

  return (
    <MenuShell active="dashboard" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
      <div className="op-page owner-dashboard">
        <section className="dash-hero" aria-labelledby="dash-title">
          <div className="dash-hero__copy">
            <header>
              <h1 id="dash-title">Ringkasan hari ini</h1>
              {ready && <p>{restaurant && summary
                ? <>{restaurant.name} · <span className="dash-date">{summary.date}</span></>
                : 'Siapkan profil restoran, lalu kelola menu dan produksi'}</p>}
            </header>
            {ready && restaurant && summary && stats && <>
              <dl className="dash-stats">
                {stats.map(([label, value, unit]) => <div key={label}>
                  <dt>{label}</dt>
                  <dd><strong>{value.toLocaleString('id-ID')}</strong>{unit}</dd>
                </div>)}
              </dl>
              <p className="dash-note">Dihitung dari catatan produksi dan pesanan, bukan prediksi</p>
            </>}
          </div>
          <div className="dash-hero__photo" aria-hidden="true">
            <Image src="/landing/kitchen.jpg" alt="" fill sizes="(max-width: 1100px) 0px, 420px" unoptimized />
          </div>
        </section>
        {status === 'loading' || loading && status !== 'error' ? <StateBlock variant="loading" title="Memuat dashboard…" /> : error || status === 'error' ? (
          <StateBlock variant="error" title="Dashboard belum dapat dimuat" action={
            <button className="rp-btn rp-btn--primary" type="button" onClick={() => {
              if (status === 'error') void refresh()
              setError(false)
              setLoading(true)
              setAttempt((value) => value + 1)
            }}>Coba lagi</button>
          } />
        ) : !restaurant ? (
          <OwnerNoRestaurant text="Profil restoran diperlukan sebelum menambahkan menu, listing, dan menerima pesanan." />
        ) : summary && (
          <div className="dash-grid">
            <section className="dash-pickup" aria-labelledby="pickup-title">
              <div className="dash-section-head">
                <h2 id="pickup-title">Pickup berikutnya</h2>
                {pickup && summary.pending > 1 && <span>{summary.pending - 1} pesanan lain menunggu</span>}
              </div>
              {pickup ? <>
                <div className="dash-pickup__when">
                  {pickupRange && <strong className="dash-time">{pickupRange}<small>WIB</small></strong>}
                  <span>{pickupDay}{overdue && <em className="dash-overdue">Lewat jadwal</em>}</span>
                </div>
                <p className="dash-pickup__who"><strong>{orderNumber(pickup.orderId)}</strong> · {pickup.customerName} · {portions.toLocaleString('id-ID')} porsi</p>
                <ul className="dash-items">
                  {pickup.items.map((item, index) => <li key={`${item.menuName}-${index}`}>
                    {item.photoUrl
                      ? <Image src={mediaUrl(item.photoUrl)} alt="" width={48} height={48} unoptimized />
                      : <span className="dash-items__empty" aria-hidden="true"><Icon name="utensils" size={18} /></span>}
                    <span>{item.menuName}</span>
                    <span className="dash-items__qty">× {item.quantity}</span>
                  </li>)}
                </ul>
                <Link className="dash-primary" href="/owner/orders/">Verifikasi pickup<Icon name="arrow-right" size={18} /></Link>
              </> : <div className="dash-empty">
                <strong>Belum ada pickup yang menunggu</strong>
                <p>Pesanan muncul di sini setelah customer memesan listing yang aktif</p>
                <Link className="dash-primary" href="/owner/listings/">Lihat listing surplus<Icon name="arrow-right" size={18} /></Link>
              </div>}
            </section>
            <nav className="dash-shortcuts" aria-label="Akses cepat">
              {shortcuts.map(([href, icon, label, hint], index) => (
                <Link key={href} href={href} className={`dash-tile dash-tile--${['warm', 'soft', 'plain', 'plain'][index]}`}>
                  <span className="dash-tile__icon"><Icon name={icon} size={18} /></span>
                  <span className="dash-tile__text"><strong>{label}</strong><small>{hint}</small></span>
                  <span className="dash-tile__arrow" aria-hidden="true"><Icon name="arrow-up-right" size={16} /></span>
                </Link>
              ))}
            </nav>
          </div>
        )}
        {session && status === 'ready' && restaurant && <OwnerRecommendations token={session.token} />}
      </div>
    </MenuShell>
  )
}
