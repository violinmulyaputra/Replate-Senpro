'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { customerRequest, customerToken, readCart, type CustomerOrder } from '../../../lib/customer-api'
import { orderDate, orderError } from '../../../lib/order-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import Price from '../../ui/Price'
import StateBlock from '../../ui/StateBlock'
import CustomerNav from '../CustomerNav'
import OrderStatus from '../order/OrderStatus'
import { OrderBadge, OrderItem, pickupWindow, restaurantName } from './OrderParts'
import { orderNumber } from '../../../lib/format'

const primaryButton = 'rp-btn rp-btn--primary rp-btn--block'

function OrderCard({ order }: { order: CustomerOrder }) {
  const pickup = pickupWindow(order)
  const showSchedule = pickup && order.status !== 'Completed' && order.status !== 'Cancelled'

  return <article className="cs-card order-history-card">
    <header>
      <div>
        <small>{orderNumber(order.orderId)}</small>
        <h2>{restaurantName(order)}</h2>
        <time dateTime={order.orderedAt}>{orderDate(order.orderedAt)}</time>
      </div>
      <OrderBadge status={order.status} />
    </header>
    <ul className="customer-order-items">
      {order.items.map((item, index) => <li key={index}><OrderItem item={item} /></li>)}
    </ul>
    {showSchedule && <div className="order-history-schedule"><strong>Jadwal pickup</strong><span>{pickup}</span></div>}
    <footer>
      <div className="customer-order-total"><small>Total reservasi</small><Price amount={order.totalAmount} /></div>
      <Link className="rp-btn rp-btn--primary" href={`/customer/order/?id=${order.orderId}`} aria-label={`Lihat Status Pesanan #RP-${order.orderId}`}>Lihat Status Pesanan</Link>
    </footer>
  </article>
}

type OrderResult =
  | { state: 'loading' | 'not-found' }
  | { state: 'error'; message: string }
  | { state: 'success'; orders: CustomerOrder[] }

export default function Orders({ detail = false }: { detail?: boolean }) {
  const router = useRouter()
  const [result, setResult] = useState<OrderResult>({ state: 'loading' })
  const [refresh, setRefresh] = useState(0)
  const [cartCount, setCartCount] = useState(0)
  const reload = () => setRefresh(value => value + 1)

  useEffect(() => {
    const controller = new AbortController()
    const token = customerToken()
    if (!token) { router.replace(loginUrl(window.location.pathname + window.location.search)); return }
    const id = Number(new URLSearchParams(window.location.search).get('id'))

    void (async () => {
      setCartCount(readCart().reduce((sum, item) => sum + item.quantity, 0))
      if (detail && (!Number.isSafeInteger(id) || id < 1)) {
        setResult({ state: 'not-found' })
        return
      }
      setResult({ state: 'loading' })
      try {
        const orders = detail
          ? [await customerRequest<CustomerOrder>(`/api/customer/orders/${id}`, token, { signal: controller.signal })]
          : await customerRequest<CustomerOrder[]>('/api/customer/orders', token, { signal: controller.signal })
        if (!controller.signal.aborted) setResult({ state: 'success', orders })
      } catch (cause) {
        if (controller.signal.aborted) return
        // shortcut: customerRequest exposes only an error message, use its HTTP status when it exposes one.
        const notFound = detail && cause instanceof Error
          && ['Order not found.', 'Permintaan gagal (404).'].includes(cause.message)
        setResult(notFound ? { state: 'not-found' } : { state: 'error', message: orderError(cause) })
      }
    })()

    return () => controller.abort()
  }, [detail, refresh, router])

  useEffect(() => {
    const onFocus = () => setRefresh(value => value + 1)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  return <main className="customer-app">
    <div className="cs-page customer-orders-page">
      {detail
        ? result.state === 'success'
          ? <OrderStatus key={result.orders[0].orderId} order={result.orders[0]} refresh={reload} />
          : <h1 className="customer-orders-sr">Status Pesanan</h1>
        : <header className="cs-header">
          <h1>Riwayat Pesanan</h1>
          <p className="cs-lead">Pantau pickup yang menunggu dan lihat arsip pesananmu.</p>
        </header>}

      {result.state === 'loading' && <StateBlock variant="loading" title={detail ? 'Memuat status pesanan…' : 'Memuat pesanan…'} />}
      {result.state === 'error' && <StateBlock variant="error"
        title={detail ? 'Status pesanan belum dapat dimuat.' : 'Riwayat pesanan belum dapat dimuat.'}
        text={result.message}
        action={<button type="button" className={primaryButton} onClick={reload}>{detail ? 'Perbarui Status' : 'Muat ulang'}</button>} />}
      {result.state === 'not-found' && <StateBlock variant="empty" title="Pesanan tidak ditemukan"
        text="Periksa tautan atau kembali ke riwayat pesanan."
        action={<Link className={primaryButton} href="/customer/orders/">Kembali ke Riwayat</Link>} />}
      {!detail && result.state === 'success' && (result.orders.length
        ? <div className="order-history">{result.orders.map(order => <OrderCard key={order.orderId} order={order} />)}</div>
        : <StateBlock variant="empty" title="Belum ada pesanan" text="Makanan yang kamu selamatkan akan tampil di sini."
          action={<Link className={primaryButton} href="/customer/">Cari Makanan</Link>} />)}
    </div>
    <CustomerNav cartCount={cartCount} active="orders" />
  </main>
}
