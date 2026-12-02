'use client'

import { wibTime as timeLabel, orderNumber } from '../../../lib/format'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SurplusListing } from '../../../lib/listing-api'
import { ownerRequest, type Production } from '../../../lib/menu-api'
import { orderDate, type OwnerOrder } from '../../../lib/order-api'
import type { Session } from '../../../lib/session'
import Icon from '../../ui/Icon'
import StateBlock from '../../ui/StateBlock'
import StatusBadge from '../../ui/StatusBadge'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import OwnerRecommendations from '../OwnerRecommendations'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const shortcuts = [
  ['/owner/settings/', 'settings', 'Pengaturan'],
  ['/owner/menu/', 'utensils', 'Menu & Produksi'],
  ['/owner/listings/', 'box', 'Listing Surplus'],
  ['/owner/orders/', 'receipt', 'Pesanan & Pickup'],
] as const
const dateKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' })
const dateLabel = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long' })
const pickupTime = (order: OwnerOrder) => order.estimatedPickupAt ?? order.pickupStart ?? ''
type Summary = { active: number; pending: number; surplus: number; pickup?: OwnerOrder; date: string }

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
  const pickupWindow = pickup && (pickup.pickupStart && pickup.pickupEnd
    ? `${dateLabel.format(new Date(pickup.pickupStart))}, ${timeLabel.format(new Date(pickup.pickupStart))}–${timeLabel.format(new Date(pickup.pickupEnd))} WIB`
    : orderDate(pickupTime(pickup)))
  const firstName = session?.name.trim().split(/\s+/)[0]
  const stats = summary && [
    ['Listing aktif', summary.active, 'listing'],
    ['Menunggu pickup', summary.pending, 'pesanan'],
    ['Surplus tercatat', summary.surplus, 'porsi'],
  ] as const

  return (
    <MenuShell active="dashboard" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
      <div className="op-page owner-dashboard">
        <header className="op-header"><div>
          <h1>{loading || error || !firstName ? 'Dashboard' : `Halo, ${firstName}`}</h1>
          {!loading && !error && <p className="op-lead">{restaurant
            ? `Kelola surplus hari ini di ${restaurant.name}.`
            : 'Siapkan profil restoran, lalu kelola menu dan produksi.'}</p>}
        </div></header>
        {status === 'loading' || loading && status !== 'error' ? <StateBlock variant="loading" title="Memuat dashboard..." /> : error || status === 'error' ? (
          <>
            <StateBlock variant="error" title="Dashboard belum dapat dimuat." />
            <button className="rp-btn rp-btn--primary" type="button" onClick={() => {
              if (status === 'error') void refresh()
              setError(false)
              setLoading(true)
              setAttempt((value) => value + 1)
            }}>Coba Lagi</button>
          </>
        ) : !restaurant ? (
          <OwnerNoRestaurant text="Profil restoran diperlukan sebelum menambahkan menu, listing, dan menerima pesanan." />
        ) : summary && stats && (
          <>
            <dl className="op-card op-card--tint dashboard-stats">
              {stats.map(([label, value, unit]) => <div key={label}>
                <dt>{label}</dt><dd><strong>{value.toLocaleString('id-ID')}</strong><small>{unit}</small></dd>
              </div>)}
            </dl>
            <p className="dashboard-note">Ringkasan dari catatan produksi dan pesanan {summary.date}. Bukan prediksi.</p>
            <nav className="op-grid-4 dashboard-shortcuts" aria-label="Akses cepat">
              {shortcuts.map(([href, icon, label]) => (
                <Link className="op-card" href={href} key={href}><Icon name={icon} size={24} />{label}</Link>
              ))}
            </nav>
            {pickup && <section className="op-card dashboard-pickup">
              <h2>Pickup berikutnya</h2>
              <strong>{orderNumber(pickup.orderId)} • {pickup.customerName}</strong>
              <p>{pickup.items.reduce((sum, item) => sum + item.quantity, 0).toLocaleString('id-ID')} porsi • {pickupWindow}</p>
              <StatusBadge status="pending" />
              <Link className="rp-btn rp-btn--primary rp-btn--block" href="/owner/orders/">Kelola Pesanan &amp; Pickup</Link>
            </section>}
          </>
        )}
        {session && status === 'ready' && restaurant && <OwnerRecommendations token={session.token} />}
      </div>
    </MenuShell>
  )
}
