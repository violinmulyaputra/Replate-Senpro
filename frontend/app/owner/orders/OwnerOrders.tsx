'use client'

import Select from '../../ui/Select'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ownerRequest, ownerToken } from '../../../lib/menu-api'
import { orderCurrency, orderDate, orderError, orderStatus, type OwnerOrder } from '../../../lib/order-api'
import Icon from '../../ui/Icon'
import StatusBadge from '../../ui/StatusBadge'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'

import OrderDetail from './OrderDetail'
import OwnerPageHeader from '../OwnerPageHeader'
import OwnerStats from '../OwnerStats'
import { orderNumber, wibTime, wibDayMonth } from '../../../lib/format'
import OwnerState from '../OwnerState'


export function Badge({ status }: { status: string }) { return <StatusBadge status={status} /> }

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
      {restaurantStatus === 'ready' && !loading && !error && !stores.length ? <><OwnerPageHeader title="Pesanan dan pengambilan" /><OwnerNoRestaurant text="Buat profil restoran sebelum menerima pesanan." /></> : selected ? <OrderDetail order={selected} onBack={() => setSelected(null)} onUpdated={updated => { setOrders(current => current.map(item => item.orderId === updated.orderId ? updated : item)); setSelected(updated) }} onRefresh={reload} /> : <>
        <OwnerPageHeader title="Pesanan dan pengambilan" action={<button className="rp-btn rp-btn--primary" onClick={() => { const pending = orders.find(item => item.status === 'Pending'); if (pending) setSelected(pending); else setStatus('Pending') }}>Verifikasi kode</button>} />
        {!loading && !error && restaurantStatus === 'ready' && <OwnerStats size="md" stats={[
          { label: 'Menunggu diambil', value: orders.filter(item => item.status === 'Pending').length },
          { label: 'Selesai', value: orders.filter(item => item.status === 'Completed').length },
          { label: 'Pendapatan selesai', value: orderCurrency(orders.filter(item => item.status === 'Completed').reduce((sum, item) => sum + item.totalAmount, 0)) },
        ]} />}
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <StateBlock variant="loading" title="Memuat pesanan…" /> : error || restaurantStatus === 'error' ? <OwnerState tone="error" title="Pesanan belum dapat dimuat" text={error || 'Restoran belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.'} action={<button type="button" className="rp-pill" onClick={reload}><Icon name="refresh" size={16} />Muat ulang</button>} /> : !orders.length ? <OwnerState title="Belum ada pesanan" text="Pesanan pelanggan akan tampil di sini setelah checkout." action={<button type="button" className="rp-pill" onClick={reload}><Icon name="refresh" size={16} />Perbarui</button>} /> : <>
          <div className="order-list-heading" id="order-list-heading"><h2>Daftar pesanan</h2><button className="rp-btn rp-btn--secondary" onClick={reload}><Icon name="refresh" size={16} /> Perbarui</button></div><section className="order-filter"><div className="order-filter__buttons" role="group" aria-label="Filter status pesanan">{['All', 'Pending', 'Completed', 'Cancelled'].map(value => <button key={value} className="op-chip" aria-pressed={status === value} onClick={() => setStatus(value)}>{value === 'All' ? 'Semua' : value === 'Pending' ? 'Menunggu diambil' : orderStatus(value)}</button>)}</div>{stores.length > 1 && <Select label="Restoran" value={restaurant} onChange={setRestaurant} options={[{ value: 'All', label: 'Semua restoran' }, ...stores.map(store => ({ value: String(store.restaurantId), label: store.name }))]} />}</section>
          {!visible.length ? <OwnerState compact title="Tidak ada pesanan untuk filter ini" text="Coba ubah pilihan filter." action={<button type="button" className="rp-pill" onClick={() => { setStatus('All'); setRestaurant('All') }}>Reset filter</button>} /> : <div className="order-list"><div className="order-table-head"><span>Pesanan</span><span>Jadwal pengambilan</span><span>Total</span><span>Status</span><span>Tindakan</span></div>{visible.map(item => {
            const pickup = item.estimatedPickupAt ? new Date(item.estimatedPickupAt) : null
            return <article className="op-row order-row" data-status={item.status} key={item.orderId}>

              <div className="order-main"><h2>{orderNumber(item.orderId)} <span>· {item.customerName}</span></h2><p>{item.items.map(line => `${line.menuName} × ${line.quantity}`).join(', ')}</p><p className="op-meta">Dipesan {orderDate(item.orderedAt)}</p></div>
              <div className="order-when">{pickup ? <><strong>{wibDayMonth.format(pickup)}</strong><small>{wibTime.format(pickup)} WIB</small></> : <small>Belum dijadwalkan</small>}</div><strong className="order-total">{orderCurrency(item.totalAmount)}</strong><Badge status={item.status}/>
              <button className="rp-btn rp-btn--ghost" onClick={() => setSelected(item)} aria-label={`Lihat pesanan ${orderNumber(item.orderId)}`}>Lihat detail<Icon name="chevron-right" size={16} /></button>
            </article>
          })}</div>}
        </>}
      </>}
    </div>
  </MenuShell>
}
