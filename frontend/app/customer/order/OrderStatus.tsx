'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { CustomerOrder } from '../../../lib/customer-api'
import { orderDate, orderStatus } from '../../../lib/order-api'
import Accordion from '../../ui/Accordion'
import Icon from '../../ui/Icon'
import Price from '../../ui/Price'
import StateBlock from '../../ui/StateBlock'
import { OrderBadge, OrderItem, pickupWindow, restaurantName } from '../orders/OrderParts'
import { orderNumber } from '../../../lib/format'

const secondaryButton = 'rp-btn rp-btn--secondary'

function OrderJourney({ order }: { order: CustomerOrder }) {
  const completed = order.status === 'Completed'
  const cancelled = order.status === 'Cancelled'
  const pickupStage = cancelled ? 'Pesanan dibatalkan' : completed || order.status === 'Pending' ? 'Menunggu pickup' : orderStatus(order.status)

  return <section className="cs-card order-status-journey">
    <h2>Perjalanan pesanan</h2>
    <ol>
      <li><Icon name="check-circle" /><div><strong>Pesanan dibuat</strong><time dateTime={order.orderedAt}>{orderDate(order.orderedAt)}</time></div></li>
      <li><Icon name="check-circle" /><div><strong>Reservasi tercatat</strong></div></li>
      <li aria-current={completed ? undefined : 'step'}>
        <Icon name={completed ? 'check-circle' : 'clock'} />
        <div><strong>{pickupStage}</strong>{!completed && <small>Tahap saat ini</small>}</div>
      </li>
      <li aria-current={completed ? 'step' : undefined} className={completed ? undefined : 'order-stage-upcoming'}>
        {completed ? <Icon name="check-circle" /> : <span className="order-stage-dot" aria-hidden="true" />}
        <div>
          <strong>Pickup diverifikasi</strong>
          {completed && order.verifiedAt && <time dateTime={order.verifiedAt}>{orderDate(order.verifiedAt)}</time>}
          {completed ? <small>Pickup terverifikasi</small> : <span>{cancelled ? 'Tidak dilakukan' : 'Belum diverifikasi'}</span>}
        </div>
      </li>
    </ol>
  </section>
}

export default function OrderStatus({ order, refresh }: { order: CustomerOrder; refresh: () => void }) {
  const [copyStatus, setCopyStatus] = useState<'copied' | 'error'>()
  const completed = order.status === 'Completed'
  const cancelled = order.status === 'Cancelled'
  const code = completed || cancelled ? null : order.pickupCode
  const name = restaurantName(order)
  const pickup = pickupWindow(order) ?? 'Konfirmasi jadwal ke restoran.'
  const address = order.restaurant?.address
  const phone = order.restaurant?.phone
  const help = completed
    ? 'Pengambilan sudah diverifikasi oleh restoran. Hubungi restoran bila ada ketidaksesuaian data.'
    : cancelled
      ? 'Pesanan dibatalkan dan kode pickup sudah tidak berlaku. Kamu bisa kembali ke beranda untuk membuat reservasi baru.'
      : 'Datang sesuai jadwal pickup dan tunjukkan kode ke staf restoran. Jika terkendala saat mengambil, hubungi restoran.'

  async function copyCode() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('error')
    }
  }

  return <>
    <header className="cs-header order-status-header">
      <Link className="cs-back" href="/customer/orders/">Kembali ke riwayat</Link>
      <h1>Status Pesanan <span>{orderNumber(order.orderId)}</span></h1>
      <strong>{name}</strong>
      <p className="cs-lead">Dipesan <time dateTime={order.orderedAt}>{orderDate(order.orderedAt)}</time></p>
      <div><OrderBadge status={order.status} /></div>
    </header>
    {completed && <StateBlock variant="success" title={order.verifiedAt ? `Pickup diverifikasi pada ${orderDate(order.verifiedAt)}.` : 'Pickup sudah diverifikasi.'} />}
    {cancelled && <p className="cs-card order-status-cancelled" role="status">Pesanan dibatalkan. Kode pickup tidak dapat digunakan.</p>}
    {code && copyStatus === 'copied' && <StateBlock variant="success" title="Kode pickup disalin." />}
    {code && copyStatus === 'error' && <StateBlock variant="error" title="Kode gagal disalin." text="Salin kode pickup secara manual." />}

    <div className="cs-grid-2 order-status-grid">
      <div className="order-status-column">
        {code && <div className="order-status-pickup">
          <section className="rp-pickup" aria-labelledby="order-pickup-title">
            <h2 id="order-pickup-title">Kode Pickup</h2>
            <strong>{code.match(/.{1,4}/g)?.join(' ')}</strong>
            <p>{code.length} karakter · Dibaca per 4 karakter</p>
            <p className="order-status-pickup-time"><Icon name="clock" size={16} />{pickup}</p>
            <p>Ambil sendiri di {name}. Pembayaran dilakukan di restoran.</p>
          </section>
          <button type="button" className={`${secondaryButton} rp-btn--block`} onClick={copyCode}>Salin Kode</button>
        </div>}
        <OrderJourney order={order} />
        <section className="cs-card order-status-location">
          <h2>Lokasi pengambilan</h2>
          <strong>{name}</strong>
          <p className="order-status-window">{pickup}</p>
          {address && <p>{address}</p>}
          {(order.restaurant?.latitude != null && order.restaurant?.longitude != null || address) && <iframe title={`Peta lokasi ${name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://maps.google.com/maps?q=${encodeURIComponent(order.restaurant?.latitude != null && order.restaurant?.longitude != null ? `${order.restaurant.latitude},${order.restaurant.longitude}` : address || "")}&output=embed`} style={{ width: "100%", height: 200, border: 0 }} />}
          {address && <a className={secondaryButton} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">Petunjuk Arah</a>}
          {phone && <>
            <a className={secondaryButton} href={`tel:${phone.replace(/[^+\d]/g, '')}`}>Hubungi Resto</a>
            <p>{phone}</p>
          </>}
        </section>
      </div>
      <div className="order-status-column">
        <section className="cs-card order-status-food">
          <h2>Ringkasan makanan</h2>
          <ul className="customer-order-items">
            {order.items.map((item, index) => <li key={index}><OrderItem item={item} /><Price amount={item.subtotal} /></li>)}
          </ul>
        </section>
        <Accordion question="Detail reservasi" open>
          <div className="customer-order-total"><small>Total reservasi</small><Price amount={order.totalAmount} /></div>
          <strong>Catatan untuk restoran</strong>
          <p>{order.restaurantNote || 'Tidak ada catatan untuk restoran.'}</p>
          <p>Informasi pembayaran QRIS belum tersedia. Pembayaran dilakukan di restoran.</p>
        </Accordion>
        <button type="button" className="rp-btn rp-btn--primary rp-btn--block" onClick={refresh}>Perbarui Status</button>
        <div className="order-status-help"><Accordion question="Bantuan" open>{help}</Accordion></div>
      </div>
    </div>
  </>
}
