'use client'

import Select from '../../ui/Select'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ownerRequest, ownerToken } from '../../../lib/menu-api'
import { orderCurrency, orderDate, orderError, orderStatus, type OwnerOrder } from '../../../lib/order-api'
import Icon from '../../ui/Icon'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'

import OrderDetail from './OrderDetail'
import { orderNumber } from '../../../lib/format'

export function Badge({ status }: { status: string }) { return <span className={`order-badge order-badge--${status.toLowerCase()}`}>{orderStatus(status)}</span> }

export default function OwnerOrders() {
  const router = useRouter()
  const [orders, setOrders] = useState<OwnerOrder[]>([])
  const { restaurant: ownerRestaurant, status: restaurantStatus, refresh: refreshRestaurant } = useOwnerRestaurant()
  const stores = ownerRestaurant ? [ownerRestaurant] : []
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [status, setStatus] = useState('All')
  const [restaurant, setRestaurant] = useState('All')
  const [selected, setSelected] = useState<OwnerOrder | null>(null)
  useEffect(() => {
    if (restaurantStatus !== 'ready') return
    const controller = new AbortController()
    const token = ownerToken()
    if (!token) { router.replace('/login/'); return }
    void (async () => {
      setLoading(true); setError('')
      if (!ownerRestaurant) { setLoading(false); return }
      try {
        const result = await ownerRequest<OwnerOrder[]>('/api/owner/orders', token, { signal: controller.signal })
        if (!controller.signal.aborted) setOrders(result)
      } catch (cause) { if (!controller.signal.aborted) setError(orderError(cause)) }
      finally { if (!controller.signal.aborted) setLoading(false) }
    })()
    return () => controller.abort()
  }, [refresh, router, restaurantStatus, ownerRestaurant])
  const visible = orders.filter(item => (status === 'All' || item.status === status) && (restaurant === 'All' || String(item.restaurantId) === restaurant))
  const currentStore = stores.find(item => String(item.restaurantId) === restaurant) ?? (stores.length === 1 ? stores[0] : undefined)
  const reload = () => restaurantStatus === 'error' ? void refreshRestaurant() : setRefresh(value => value + 1)
  return <MenuShell restaurant={currentStore?.name ?? (stores.length ? 'Semua Restoran' : '')} location={currentStore?.address} active="orders">
    <div className="orders-page">
      {restaurantStatus === 'ready' && !loading && !error && !stores.length ? <><header className="orders-heading"><h1>Buat profil restoran terlebih dahulu</h1><p>Siapkan profil restoran, lalu kelola menu dan produksi.</p></header><OwnerNoRestaurant /></> : selected ? <OrderDetail order={selected} onBack={() => setSelected(null)} onUpdated={updated => { setOrders(current => current.map(item => item.orderId === updated.orderId ? updated : item)); setSelected(updated) }} onRefresh={reload} /> : <>
        <header className="orders-heading"><h1>Pesanan &amp; Verifikasi Pickup</h1><p>Lihat pesanan pelanggan dan verifikasi saat makanan diambil.</p></header>
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <section className="order-panel order-loading" role="status">Memuat pesanan...<div/><div/></section> : error || restaurantStatus === 'error' ? <section className="order-panel" role="alert"><p>{error || 'Restoran belum dapat dimuat.'}</p><button className="order-button" onClick={reload}>Coba lagi</button></section> : !orders.length ? <section className="order-panel order-empty"><span><Icon name="receipt" /></span><h2>Belum ada pesanan</h2><p>Pesanan pelanggan akan tampil di sini setelah checkout.</p><button className="order-button order-button--dark" onClick={reload}>Perbarui</button></section> : <>
          <section className="order-panel order-filter"><h2>Filter pesanan</h2><strong>Status</strong><div className="order-filter__buttons" role="group" aria-label="Filter status pesanan">{['All', 'Pending', 'Completed', 'Cancelled'].map(value => <button key={value} className={status === value ? 'selected' : ''} aria-pressed={status === value} onClick={() => setStatus(value)}>{value === 'All' ? 'Semua Pesanan' : orderStatus(value)}</button>)}</div>
          {stores.length > 1 ? <Select label="Restoran" value={restaurant} onChange={setRestaurant} options={[{ value: 'All', label: 'Semua Restoran' }, ...stores.map(store => ({ value: String(store.restaurantId), label: store.name }))]} /> : <p>Restoran: {currentStore?.name}</p>}
          <button className="order-button" onClick={reload}>Perbarui</button></section>
          {!visible.length ? <section className="order-panel order-empty"><span><Icon name="receipt" /></span><h2>Tidak ada pesanan untuk filter ini.</h2><p>Coba ubah pilihan filter.</p><button className="order-button order-button--dark" onClick={() => { setStatus('All'); setRestaurant('All') }}>Reset Filter</button></section> : visible.map(item => <article className="order-panel order-card" key={item.orderId}><h2>{orderNumber(item.orderId)} • {item.customerName}</h2><p className="order-muted">{orderDate(item.orderedAt)}</p><Badge status={item.status}/><p>{item.items.map(line => `${line.menuName} × ${line.quantity}`).join(', ')}</p><strong className="order-total">{orderCurrency(item.totalAmount)}</strong><p className="order-pickup">{item.estimatedPickupAt ? orderDate(item.estimatedPickupAt) : 'Belum dijadwalkan'}</p><button className="order-button" onClick={() => setSelected(item)} aria-label={`Lihat pesanan ${orderNumber(item.orderId)}`}>Lihat</button></article>)}
        </>}
      </>}
    </div>
  </MenuShell>
}
