'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { mediaUrl, ownerRequest, ownerToken } from '../../../lib/menu-api'
import { orderCurrency, orderDate, orderError, type OwnerOrder } from '../../../lib/order-api'
import { Badge } from './OwnerOrders'
import CodeInput from '../../ui/CodeInput'
import { orderNumber } from '../../../lib/format'

export default function OrderDetail({ order, onBack, onUpdated, onRefresh }: { order: OwnerOrder; onBack: () => void; onUpdated: (order: OwnerOrder) => void; onRefresh: () => void }) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [alreadyVerified, setAlreadyVerified] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = ownerToken()
    if (!token) { router.replace('/login/'); return }
    if (verifying) return
    setVerifying(true); setError('')
    try {
      const updated = await ownerRequest<OwnerOrder>(`/api/owner/orders/${order.orderId}/verify-pickup`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickupCode: code.trim().toUpperCase() }) })
      onUpdated(updated); setFeedback('Pickup berhasil diverifikasi. Pesanan selesai.')
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'Order was cancelled.') setCancelled(true)
      if (cause instanceof Error && cause.message === 'Pickup was already verified.') setAlreadyVerified(true)
      setError(orderError(cause))
    }
    finally { setVerifying(false) }
  }
  const pending = order.status === 'Pending' && !order.verifiedAt && !alreadyVerified && !cancelled
  return <><header className="orders-heading"><h1>Pesanan {orderNumber(order.orderId)}</h1><p>{order.customerName} • {order.restaurantName} • {orderDate(order.orderedAt)}</p></header><button className="order-back" onClick={onBack}>← Kembali ke daftar pesanan</button><div className="order-detail-status"><Badge status={order.status}/></div>
    {(feedback || error || order.status === 'Cancelled' || order.status === 'Completed') && <p className={`order-notice ${feedback ? 'order-notice--success' : ''}`} role={feedback ? 'status' : 'alert'}>{feedback || error || (order.status === 'Cancelled' ? 'Pesanan sudah dibatalkan. Pickup tidak dapat diverifikasi.' : 'Pesanan sudah selesai. Pickup tidak dapat diverifikasi ulang.')}</p>}
    <div className="order-detail-grid"><div className="order-detail-main"><section className="order-panel op-card"><h2>Item pesanan</h2><ul className="order-items">{order.items.map((item, index) => <li key={index}><Image src={item.photoUrl ? mediaUrl(item.photoUrl) : '/menu/chicken.jpg'} alt="" width={64} height={64} unoptimized/><div><strong>{item.menuName}</strong><small>{item.quantity} × {orderCurrency(item.unitPrice)}</small><b>{orderCurrency(item.subtotal)}</b></div></li>)}</ul></section><section className="order-panel op-card"><h2>Total &amp; catatan</h2><strong className="order-total">{orderCurrency(order.totalAmount)}</strong><h3>Catatan pelanggan</h3><p className="order-muted">{order.restaurantNote || 'Tidak ada catatan untuk restoran.'}</p><p className="order-pickup">Pickup: {order.estimatedPickupAt ? orderDate(order.estimatedPickupAt) : 'Belum dijadwalkan'}</p>{order.verifiedAt && <p className="order-muted">Waktu verifikasi: {orderDate(order.verifiedAt)}</p>}</section></div><section className="order-panel op-card order-verify">{pending ? <><h2>Verifikasi pickup</h2><form onSubmit={verify}><span>Kode pickup pelanggan</span><CodeInput onChange={setCode} disabled={verifying} /><small id="pickup-help">Masukkan 12 karakter dari kode pada pesanan pelanggan.</small><button className="rp-btn rp-btn--primary" disabled={verifying}>{verifying ? 'Memverifikasi…' : 'Verifikasi'}</button></form><p className="order-muted">Kode hanya bisa dipakai sekali. Verifikasi hanya saat pelanggan mengambil makanan.</p></> : <><h2>{order.status === 'Cancelled' || cancelled ? 'Pesanan dibatalkan' : 'Pickup sudah selesai'}</h2><p className="order-muted">{order.status === 'Cancelled' || cancelled ? 'Pesanan dibatalkan dan tidak dapat diverifikasi.' : 'Pesanan tidak dapat diverifikasi ulang.'}</p><button className="rp-btn rp-btn--secondary" onClick={() => { onBack(); onRefresh() }}>Perbarui</button></>}</section></div>
  </>
}
