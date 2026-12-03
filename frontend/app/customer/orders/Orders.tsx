'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { customerRequest, customerToken, readCart, type CustomerOrder } from '../../../lib/customer-api'
import { orderError } from '../../../lib/order-api'
import { loginUrl } from '../../../lib/return-url.mjs'
import StateBlock from '../../ui/StateBlock'
import CustomerNav from '../CustomerNav'
import CustomerState from '../CustomerState'
import Icon from '../../ui/Icon'
import OrderStatus from '../order/OrderStatus'
import { ActiveOrderCard, HistoryRow, isFinished } from './OrderList'

function OrderSections({ orders }: { orders: CustomerOrder[] }) {
  const active = orders.filter(order => !isFinished(order))
  const history = orders.filter(isFinished)
  const completed = history.filter(order => order.status === 'Completed').length
  return <>
    <section className="orders-section" aria-labelledby="active-title">
      <div className="orders-section__head"><h2 id="active-title">Pesanan aktif</h2><span>{active.length} pesanan</span></div>
      {active.length
        ? <div className="orders-active-list">{active.map(order => <ActiveOrderCard key={order.orderId} order={order} />)}</div>
        : <p className="orders-none">Tidak ada pesanan yang menunggu diambil. <Link href="/customer/">Cari makanan surplus</Link></p>}
    </section>
    {history.length > 0 && <section className="orders-section" aria-labelledby="history-title">
      <div className="orders-section__head"><h2 id="history-title">Riwayat pesanan</h2><span>{completed} selesai</span></div>
      <ul className="orders-history">{history.map(order => <HistoryRow key={order.orderId} order={order} />)}</ul>
    </section>}
  </>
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
    <CustomerNav cartCount={cartCount} active="orders" />
    <div className={`cs-page customer-orders-page${detail ? '' : ' orders-list-page'}`}>
      {detail
        ? result.state === 'success'
          ? <OrderStatus key={result.orders[0].orderId} order={result.orders[0]} refresh={reload} />
          : <h1 className="customer-orders-sr">Status Pesanan</h1>
        : <header className="cs-header orders-header">
          <h1>Pesanan saya</h1>
          <p className="cs-lead">Cek jadwal ambil dan riwayat pesananmu.</p>
        </header>}

      {result.state === 'loading' && <StateBlock variant="loading" title={detail ? 'Memuat status pesanan…' : 'Memuat pesanan…'} />}
      {result.state === 'error' && <CustomerState tone="error" icon="alert-circle"
        title={detail ? 'Detail pesanan belum dapat dimuat' : 'Pesanan belum dapat dimuat'}
        text={`${result.message} Periksa koneksi internet, lalu coba lagi.`}
        action={<button type="button" className="rp-pill" onClick={reload}><Icon name="refresh" size={16} />Muat ulang</button>} />}
      {result.state === 'not-found' && <CustomerState icon="receipt" title="Pesanan tidak ditemukan"
        text="Periksa tautan atau kembali ke daftar pesanan."
        action={<Link className="rp-pill" href="/customer/orders/">Kembali ke pesanan<Icon name="arrow-right" size={16} /></Link>} />}
      {!detail && result.state === 'success' && (result.orders.length
        ? <OrderSections orders={result.orders} />
        : <CustomerState icon="receipt" title="Belum ada pesanan" text="Makanan surplus yang kamu pesan akan tampil di sini."
          action={<Link className="rp-pill" href="/customer/">Cari makanan<Icon name="arrow-right" size={16} /></Link>} />)}
    </div>
  </main>
}
