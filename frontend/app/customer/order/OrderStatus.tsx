'use client'

import Image from 'next/image'
import { useState } from 'react'
import type { CustomerOrder } from '../../../lib/customer-api'
import { orderNumber, rupiah, wibWeekday } from '../../../lib/format'
import { mediaUrl } from '../../../lib/menu-api'
import { orderDate, orderStatus } from '../../../lib/order-api'
import Icon, { type IconName } from '../../ui/Icon'
import BackLink from '../../ui/BackLink'
import StatusBadge from '../../ui/StatusBadge'
import Notice from '../../ui/Notice'
import { schedule } from '../orders/OrderList'
import { restaurantName } from '../orders/OrderParts'


type Stage = { label: string; note?: string; icon: IconName; state: 'done' | 'current' | 'upcoming' }

function stages(order: CustomerOrder, expired: boolean): Stage[] {
  const completed = order.status === 'Completed'
  const cancelled = order.status === 'Cancelled'
  const waiting = cancelled ? 'Pesanan dibatalkan' : order.status === 'Pending' || completed ? 'Menunggu diambil' : orderStatus(order.status)
  return [
    { label: 'Pesanan dibuat', note: orderDate(order.orderedAt), icon: 'check-circle', state: 'done' },
    { label: 'Reservasi tercatat', icon: 'check-circle', state: 'done' },
    {
      label: waiting,
      note: completed ? undefined : cancelled ? 'Kode pickup tidak berlaku' : expired ? 'Jadwal ambil sudah lewat' : 'Tahap saat ini',
      icon: completed ? 'check-circle' : cancelled ? 'x' : 'clock',
      state: completed ? 'done' : 'current',
    },
    {
      label: 'Pengambilan diverifikasi',
      note: completed ? (order.verifiedAt ? orderDate(order.verifiedAt) : 'Sudah diverifikasi') : cancelled ? 'Tidak dilakukan' : 'Belum diverifikasi',
      icon: 'check-circle',
      state: completed ? 'current' : 'upcoming',
    },
  ]
}


function mapSource(order: CustomerOrder) {
  const r = order.restaurant
  if (r?.latitude != null && r?.longitude != null) {
    const d = 0.006
    const bbox = [r.longitude - d, r.latitude - d / 2, r.longitude + d, r.latitude + d / 2].join(',')
    return { src: `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${r.latitude},${r.longitude}`, credit: '© OpenStreetMap contributors' }
  }
  if (r?.address) return { src: `https://maps.google.com/maps?q=${encodeURIComponent(r.address)}&output=embed`, credit: 'Peta dari Google Maps' }
  return null
}

export default function OrderStatus({ order, refresh }: { order: CustomerOrder; refresh: () => void }) {
  const [copied, setCopied] = useState<'copied' | 'error'>()
  const completed = order.status === 'Completed'
  const cancelled = order.status === 'Cancelled'
  const pickup = schedule(order)
  const expired = Boolean(pickup?.expired) && !completed && !cancelled
  const code = completed || cancelled ? null : order.pickupCode
  const name = restaurantName(order)
  const address = order.restaurant?.address
  const phone = order.restaurant?.phone
  const map = mapSource(order)
  const pickupStart = order.pickupStart ?? order.estimatedPickupAt
  const help = completed
    ? 'Pengambilan sudah diverifikasi. Hubungi restoran bila ada ketidaksesuaian.'
    : cancelled
      ? 'Pesanan dibatalkan dan kode pickup tidak berlaku lagi. Kamu bisa memesan makanan lain dari marketplace.'
      : 'Kalau terlambat atau kesulitan menemukan lokasi, hubungi restoran.'

  async function copyCode() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied('copied')
      window.setTimeout(() => setCopied(undefined), 2500)
    } catch {
      setCopied('error')
    }
  }

  return <div className="od">
    <header className="od-head">
      <BackLink href="/customer/orders/" label="Kembali ke pesanan" />
      <div className="od-head__row">
        <div>
          <h1>Detail pesanan</h1>
          <p>{orderNumber(order.orderId)} · <time dateTime={order.orderedAt}>{orderDate(order.orderedAt)}</time></p>
        </div>
        <StatusBadge status={order.status} expired={expired} />
      </div>
    </header>

    <div className="od-grid">
      <div className="od-main">
        {code && <section className="od-ticket" aria-labelledby="od-code-title">
          <h2 id="od-code-title">Kode pengambilan</h2>
          <div className="od-ticket__code">
            <strong>{code.match(/.{1,4}/g)?.join(' ')}</strong>
            <button type="button" onClick={copyCode} aria-live="polite">
              <Icon name={copied === 'copied' ? 'check' : 'copy'} size={16} />{copied === 'copied' ? 'Disalin' : 'Salin kode'}
            </button>
          </div>
          <p>{copied === 'error' ? 'Kode gagal disalin. Salin secara manual.' : 'Tunjukkan kode ini ke staf restoran saat mengambil pesanan.'}</p>
          {pickup && pickupStart && <div className="od-ticket__time">
            <Icon name="calendar" size={21} />
            <div><span>{wibWeekday.format(new Date(pickupStart))}</span><strong>{pickup.range}</strong></div>
          </div>}
        </section>}
        {completed && <Notice tone="success">{order.verifiedAt ? `Pengambilan diverifikasi pada ${orderDate(order.verifiedAt)}` : 'Pengambilan sudah diverifikasi'}</Notice>}
        {cancelled && <Notice tone="error" role="status">Pesanan dibatalkan. Kode pickup tidak dapat digunakan.</Notice>}

        <section className="od-section" aria-labelledby="od-location-title">
          <h2 id="od-location-title">Lokasi pengambilan</h2>
          <div className="od-place">
            <span className="od-place__badge"><Icon name="pin" size={21} /></span>
            <div><strong>{name}</strong>{address && <span>{address}</span>}</div>
          </div>
          {map && <figure className="od-map">
            <iframe title={`Peta lokasi ${name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={map.src} />
            <figcaption>{map.credit}</figcaption>
          </figure>}
          {(address || phone) && <div className="od-actions">
            {address && <a className="od-soft" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer"><Icon name="arrow-up-right" size={16} />Petunjuk arah</a>}
            {phone && <a className="od-soft" href={`tel:${phone.replace(/[^+\d]/g, '')}`}><Icon name="phone" size={16} />Hubungi resto</a>}
          </div>}
        </section>

        <section className="od-section od-journey" aria-labelledby="od-journey-title">
          <h2 id="od-journey-title">Perjalanan pesanan</h2>
          <ol>
            {stages(order, expired).map(stage => <li key={stage.label} className={`is-${stage.state}`} aria-current={stage.state === 'current' ? 'step' : undefined}>
              <Icon name={stage.icon} size={18} />
              <div><strong>{stage.label}</strong>{stage.note && <span>{stage.note}</span>}</div>
            </li>)}
          </ol>
          <button type="button" className="od-refresh" onClick={refresh}><Icon name="refresh" size={16} />Perbarui status</button>
        </section>
      </div>

      <aside className="od-side">
        <section className="od-summary" aria-labelledby="od-summary-title">
          <h2 id="od-summary-title">Ringkasan pesanan</h2>
          <ul>
            {order.items.map((item, index) => <li key={index}>
              {item.photoUrl ? <Image src={mediaUrl(item.photoUrl)} alt="" width={58} height={58} unoptimized /> : <span className="rp-photo-placeholder rp-photo-placeholder--thumb" style={{ width: 58, height: 58 }} role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}
              <div><strong>{item.menuName}</strong><span>{item.quantity} porsi{order.items.length > 1 ? ` · ${rupiah(item.subtotal)}` : ''}</span></div>
            </li>)}
          </ul>
          <div className="od-summary__total"><span>Total reservasi</span><strong>{rupiah(order.totalAmount)}</strong></div>
          <p>Bayar langsung di restoran saat mengambil pesanan.</p>
          <div className="od-summary__note">
            <h3>Catatan untuk restoran</h3>
            <p>{order.restaurantNote || 'Tidak ada catatan.'}</p>
          </div>
        </section>
        <section className="od-help">
          <h2><Icon name="info" size={17} />Butuh bantuan?</h2>
          <p>{help}</p>
        </section>
      </aside>
    </div>
  </div>
}
