'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { orderNumber, wibTime, wibDate } from '../../../lib/format'
import { mediaUrl, ownerRequest, ownerToken } from '../../../lib/menu-api'
import { orderCurrency, orderDate, orderError, type OwnerOrder } from '../../../lib/order-api'
import CodeInput from '../../ui/CodeInput'
import Icon, { type IconName } from '../../ui/Icon'
import BackLink from '../../ui/BackLink'
import Notice from '../../ui/Notice'

const CODE_LENGTH = 12
const statusView: Record<string, { label: string; icon: IconName; tone: string }> = {
  Pending: { label: 'Menunggu diambil', icon: 'clock', tone: 'pending' },
  Completed: { label: 'Selesai', icon: 'check-circle', tone: 'done' },
  Cancelled: { label: 'Dibatalkan', icon: 'x', tone: 'cancelled' },
}

function pickupLabel(order: OwnerOrder) {
  if (order.pickupStart && order.pickupEnd) {
    const start = new Date(order.pickupStart)
    return `${wibDate.format(start)} · ${wibTime.format(start)}–${wibTime.format(new Date(order.pickupEnd))} WIB`
  }
  return order.estimatedPickupAt ? orderDate(order.estimatedPickupAt) : 'Belum dijadwalkan'
}

type OrderDetailProps = { order: OwnerOrder; onBack: () => void; onUpdated: (order: OwnerOrder) => void; onRefresh: () => void }

export default function OrderDetail({ order, onBack, onUpdated, onRefresh }: OrderDetailProps) {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [error, setError] = useState('')
  const [alreadyVerified, setAlreadyVerified] = useState(false)
  const [cancelled, setCancelled] = useState(false)

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = ownerToken()
    if (!token) { router.replace('/login/'); return }
    if (verifying || code.length < CODE_LENGTH) return
    setVerifying(true)
    setError('')
    try {
      const updated = await ownerRequest<OwnerOrder>(`/api/owner/orders/${order.orderId}/verify-pickup`, token, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pickupCode: code.trim().toUpperCase() }),
      })
      onUpdated(updated)
      setVerified(true)
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'Order was cancelled.') setCancelled(true)
      if (cause instanceof Error && cause.message === 'Pickup was already verified.') setAlreadyVerified(true)
      setError(orderError(cause))
    } finally {
      setVerifying(false)
    }
  }

  useEffect(() => { document.querySelector<HTMLInputElement>('.pd-verify .code-input input')?.focus() }, [order.orderId])

  const isCancelled = order.status === 'Cancelled' || cancelled
  const pending = order.status === 'Pending' && !order.verifiedAt && !alreadyVerified && !isCancelled
  const status = statusView[isCancelled ? 'Cancelled' : order.status] ?? statusView.Pending

  return <div className="pd-page">
    <header className="pd-header">
      <BackLink onClick={onBack} label="Daftar pesanan" />
      <div className="pd-title">
        <h1>{orderNumber(order.orderId)}</h1>
        <span className={`pd-status pd-status--${status.tone}`}><Icon name={status.icon} size={16} />{status.label}</span>
      </div>
      <p>{order.customerName} · Dipesan {orderDate(order.orderedAt)}</p>
    </header>

    <section className="pd-pickup" aria-label="Jadwal pengambilan">
      <span className="pd-pickup__icon" aria-hidden="true"><Icon name="calendar" size={20} /></span>
      <div><span>Jadwal pengambilan</span><strong>{pickupLabel(order)}</strong></div>
      <b>{order.restaurantName}</b>
    </section>

    <div className="pd-grid">
      <section className="rp-panel pd-card pd-summary" aria-labelledby="pd-summary-title">
        <h2 id="pd-summary-title">Ringkasan pesanan</h2>
        <ul className="pd-items">{order.items.map((item, index) => <li key={`${item.menuName}-${index}`}>
          <span className="pd-items__thumb">{item.photoUrl ? <Image src={mediaUrl(item.photoUrl)} alt="" fill sizes="44px" unoptimized /> : <Icon name="utensils" size={18} />}</span>
          <div><strong>{item.menuName}</strong><small>{item.quantity} porsi × {orderCurrency(item.unitPrice)}</small></div>
          <b>{orderCurrency(item.subtotal)}</b>
        </li>)}</ul>
        <div className="pd-total"><span>Total pesanan</span><strong>{orderCurrency(order.totalAmount)}</strong></div>
        <div className="pd-note"><h3>Catatan pelanggan</h3><p>{order.restaurantNote || 'Tidak ada catatan untuk restoran.'}</p></div>
      </section>

      <section className="rp-panel pd-card pd-verify" aria-labelledby="pd-verify-title">
        <h2 id="pd-verify-title"><Icon name="scan" size={22} />Verifikasi pengambilan</h2>
        {pending ? <form onSubmit={verify} noValidate>
          <span className="pd-label">Kode pengambilan pelanggan</span>
          <CodeInput onChange={value => { setCode(value); setError('') }} disabled={verifying} />
          <small id="pickup-help">Masukkan {CODE_LENGTH} karakter dari detail pesanan pelanggan.</small>
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" className="pd-submit" disabled={verifying || code.length < CODE_LENGTH}>{verifying ? 'Memverifikasi…' : 'Verifikasi kode'}</button>
          <Notice role={null}>Kode hanya berlaku sekali. Verifikasi saat pelanggan datang mengambil pesanan.</Notice>
        </form> : <div className="pd-done">
          <span className={`pd-done__icon${isCancelled ? ' is-cancelled' : ''}`}><Icon name={isCancelled ? 'x' : 'check-circle'} size={26} /></span>
          <strong role="status">{isCancelled ? 'Pesanan dibatalkan' : verified ? 'Pengambilan berhasil diverifikasi' : 'Pengambilan sudah diverifikasi'}</strong>
          <p>{isCancelled ? 'Pesanan ini tidak dapat diverifikasi.'
            : order.verifiedAt ? `Diverifikasi ${orderDate(order.verifiedAt)}. Pesanan selesai.` : 'Pesanan selesai dan tidak dapat diverifikasi ulang.'}</p>
          <button type="button" className="pd-secondary" onClick={() => { onBack(); onRefresh() }}><Icon name="arrow-left" size={16} />Kembali ke daftar</button>
        </div>}
      </section>
    </div>
  </div>
}
