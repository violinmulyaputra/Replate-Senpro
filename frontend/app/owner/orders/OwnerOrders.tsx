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
import { orderNumber, wibTime } from '../../../lib/format'

export function Badge({ status }: { status: string }) { return <span className={`rp-badge rp-badge--${status.toLowerCase()}`}>{orderStatus(status)}</span> }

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
        <header className="orders-heading"><h1>Pesanan dan verifikasi pickup</h1><p>Lihat pesanan pelanggan dan verifikasi saat makanan diambil</p></header>
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <section className="order-panel order-loading" role="status">Memuat pesanan...<div/><div/></section> : error || restaurantStatus === 'error' ? <section className="order-panel" role="alert"><p>{error || 'Restoran belum dapat dimuat.'}</p><button className="rp-btn rp-btn--secondary" onClick={reload}>Coba lagi</button></section> : !orders.length ? <section className="order-panel order-empty"><span><Icon name="receipt" /></span><h2>Belum ada pesanan</h2><p>Pesanan pelanggan akan tampil di sini setelah checkout.</p><button className="rp-btn rp-btn--primary" onClick={reload}>Perbarui</button></section> : <>
          <section className="order-filter"><div className="order-filter__buttons" role="group" aria-label="Filter status pesanan">{['All', 'Pending', 'Completed', 'Cancelled'].map(value => <button key={value} className="op-chip" aria-pressed={status === value} onClick={() => setStatus(value)}>{value === 'All' ? 'Semua pesanan' : value === 'Pending' ? 'Menunggu pickup' : orderStatus(value)}</button>)}</div>{stores.length > 1 && <Select label="Restoran" value={restaurant} onChange={setRestaurant} options={[{ value: 'All', label: 'Semua restoran' }, ...stores.map(store => ({ value: String(store.restaurantId), label: store.name }))]} />}<button className="rp-btn rp-btn--secondary" onClick={reload}>Perbarui</button></section>
          {!visible.length ? <section className="order-panel order-empty"><span><Icon name="receipt" /></span><h2>Tidak ada pesanan untuk filter ini</h2><p>Coba ubah pilihan filter.</p><button className="rp-btn rp-btn--primary" onClick={() => { setStatus('All'); setRestaurant('All') }}>Reset filter</button></section> : <div className="op-card op-row-list order-list">{visible.map(item => <article className="op-row order-row" key={item.orderId}><div><h2>{orderNumber(item.orderId)} · {item.customerName}</h2><p className="op-meta">{item.items.map(line => `${line.menuName} × ${line.quantity}`).join(', ')}</p><p className="op-meta">{orderDate(item.orderedAt)}</p></div><div>{item.estimatedPickupAt ? <><span className="order-pickup">{wibTime.format(new Date(item.estimatedPickupAt))} WIB</span><p className="op-meta">{orderDate(item.estimatedPickupAt)}</p></> : <span className="op-meta">Belum dijadwalkan</span>}</div><strong className="order-total">{orderCurrency(item.totalAmount)}</strong><Badge status={item.status}/><button className="rp-btn rp-btn--ghost" onClick={() => setSelected(item)} aria-label={`Lihat pesanan ${orderNumber(item.orderId)}`}>Lihat</button></article>)}</div>}
        </>}
      </>}
    </div>
  </MenuShell>
}
