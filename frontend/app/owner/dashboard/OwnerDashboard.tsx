'use client'

import { wibTime as timeLabel, orderNumber, wibDateLong } from '../../../lib/format'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SurplusListing } from '../../../lib/listing-api'
import { ownerRequest, type Production } from '../../../lib/menu-api'
import { orderDate, type OwnerOrder } from '../../../lib/order-api'
import type { Session } from '../../../lib/session'
import Icon from '../../ui/Icon'
import Badge from '../../ui/Badge'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerPageHeader from '../OwnerPageHeader'
import OwnerStats from '../OwnerStats'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import OwnerRecommendations from '../OwnerRecommendations'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'
import OwnerState from '../OwnerState'


const shortcuts = [
  ['/owner/menu/', 'utensils', 'Menu & produksi', 'Catat produksi harian'],
  ['/owner/listings/', 'box', 'Listing surplus', 'Terbitkan sisa produksi'],
  ['/owner/orders/', 'receipt', 'Pesanan', 'Verifikasi kode pickup'],
  ['/owner/settings/', 'settings', 'Pengaturan', 'Profil dan jam buka'],
] as const
const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' })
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
          date: wibDateLong.format(now),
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
  const pickupDay = pickup && (pickup.pickupStart ? wibDateLong.format(new Date(pickup.pickupStart)) : orderDate(pickupTime(pickup)))
  const stats = summary && [
    { label: 'Menunggu diambil', value: summary.pending, unit: 'pesanan', icon: 'clock' as const },
    { label: 'Listing aktif', value: summary.active, unit: 'listing', icon: 'box' as const },
    { label: 'Surplus tercatat', value: summary.surplus, unit: 'porsi', icon: 'leaf' as const },
  ]
  const ready = !loading && !error && status === 'ready'
  const overdue = summary?.overdue ?? false

  return (
    <MenuShell active="dashboard" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
      <div className="op-page owner-dashboard">
        <OwnerPageHeader title="Ringkasan hari ini" action={ready && summary && <span className="dash-date"><Icon name="calendar" size={17} />{summary.date}</span>} />
        {ready && restaurant && stats && <OwnerStats stats={stats} size="lg" />}
        {status === 'loading' || loading && status !== 'error' ? <StateBlock variant="loading" title="Memuat dashboard…" /> : error || status === 'error' ? (
          <OwnerState tone="error" title="Dashboard belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi." action={
            <button className="rp-pill" type="button" onClick={() => {
              if (status === 'error') void refresh()
              setError(false)
              setLoading(true)
              setAttempt((value) => value + 1)
            }}><Icon name="refresh" size={16} />Muat ulang</button>
          } />
        ) : !restaurant ? (
          <OwnerNoRestaurant text="Profil restoran diperlukan sebelum menambahkan menu, listing, dan menerima pesanan." />
        ) : summary && (
          <div className="dash-grid">
            <section className="dash-pickup" aria-labelledby="pickup-title">
              <div className="dash-section-head">
                <h2 id="pickup-title">Pengambilan berikutnya</h2>
                {pickup && <Badge tone={overdue ? 'neutral' : 'pending'} icon={overdue ? 'alert-circle' : 'clock'}>{overdue ? 'Lewat jadwal' : 'Menunggu diambil'}</Badge>}
              </div>
              {pickup ? <>
                <div className="dash-pickup__when">
                  {pickupRange && <strong className="dash-time">{pickupRange}<small>WIB</small></strong>}
                  <span>{pickupDay}</span>
                </div>
                <p className="dash-pickup__who"><strong>{orderNumber(pickup.orderId)}</strong> · {pickup.customerName}</p>
                <ul className="dash-items">
                  {pickup.items.map((item, index) => <li key={`${item.menuName}-${index}`}>
                    <span className="dash-items__empty" aria-hidden="true"><Icon name="utensils" size={18} /></span>
                    <span>{item.menuName}</span>
                    <span className="dash-items__qty">{item.quantity} porsi</span>
                  </li>)}
                </ul>
                <Link className="dash-primary" href="/owner/orders/">Verifikasi pengambilan<Icon name="arrow-right" size={18} /></Link>
                {summary.pending > 1 && <span className="dash-other">{summary.pending - 1} pesanan lain menunggu</span>}
              </> : <div className="dash-empty">
                <strong>Belum ada pickup yang menunggu</strong>
                <p>Pesanan muncul di sini setelah customer memesan listing yang aktif</p>
                <Link className="dash-primary" href="/owner/listings/">Lihat listing surplus<Icon name="arrow-right" size={18} /></Link>
              </div>}
            </section>
            <nav className="dash-shortcuts" aria-label="Akses cepat">
              <h2>Pintasan operasional</h2>
              {shortcuts.map(([href, icon, label, hint]) => (
                <Link key={href} href={href} className="dash-tile">
                  <span className="dash-tile__icon"><Icon name={icon} size={18} /></span>
                  <span className="dash-tile__text"><strong>{label}</strong><small>{hint}</small></span>
                  <span className="dash-tile__arrow" aria-hidden="true"><Icon name="chevron-right" size={16} /></span>
                </Link>
              ))}
            </nav>
          </div>
        )}
        {ready && restaurant && summary && <p className="dash-note"><Icon name="info" size={16} />Dihitung dari catatan produksi dan pesanan, bukan prediksi</p>}
        {session && status === 'ready' && restaurant && <OwnerRecommendations token={session.token} />}
      </div>
    </MenuShell>
  )
}
