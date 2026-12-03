import Image from 'next/image'
import Link from 'next/link'
import type { CustomerOrder } from '../../../lib/customer-api'
import { orderNumber, rupiah, wibDate, wibTime } from '../../../lib/format'
import { mediaUrl } from '../../../lib/menu-api'
import { orderStatus } from '../../../lib/order-api'
import Icon from '../../ui/Icon'
import StatusBadge from '../../ui/StatusBadge'
import { restaurantName } from './OrderParts'

const day = wibDate
const time = wibTime

export const isFinished = (order: CustomerOrder) => order.status === 'Completed' || order.status === 'Cancelled'

/** Nama menu pertama, ditambah jumlah menu lain bila pesanan berisi lebih dari satu menu. */
function summary(order: CustomerOrder) {
  const [first, ...rest] = order.items
  const portions = order.items.reduce((sum, item) => sum + item.quantity, 0)
  return {
    name: first ? first.menuName + (rest.length ? ` +${rest.length} menu` : '') : 'Pesanan',
    photo: first?.photoUrl ? mediaUrl(first.photoUrl) : null,
    portions,
  }
}

export function schedule(order: CustomerOrder) {
  const start = order.pickupStart ?? order.estimatedPickupAt
  if (!start || !Number.isFinite(Date.parse(start))) return null
  const end = order.pickupEnd && Number.isFinite(Date.parse(order.pickupEnd)) ? order.pickupEnd : null
  const startDay = day.format(new Date(start))
  const endDay = end ? day.format(new Date(end)) : startDay
  const endLabel = end ? '–' + (endDay === startDay ? '' : endDay.replace(/ \d{4}$/, '') + ', ') + time.format(new Date(end)) : ''
  return {
    date: startDay,
    range: `${time.format(new Date(start))}${endLabel} WIB`,
    expired: end ? Date.parse(end) < Date.now() : false,
  }
}

export function ActiveOrderCard({ order }: { order: CustomerOrder }) {
  const { name, photo, portions } = summary(order)
  const pickup = schedule(order)
  return <article className="order-active">
    <div className="order-active__info">
      <div className="order-active__top">
        <span className="order-active__number">{orderNumber(order.orderId)}</span>
        <StatusBadge status={order.status} expired={pickup?.expired} />
      </div>
      <div className="order-active__menu">
        {photo ? <Image src={photo} alt="" width={78} height={78} unoptimized /> : <span className="rp-photo-placeholder rp-photo-placeholder--thumb" style={{ width: 78, height: 78 }} role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}
        <div>
          <h3>{name}</h3>
          <p>{restaurantName(order)} · {portions} porsi</p>
        </div>
      </div>
      <p className="order-active__total"><span>Total</span><strong>{rupiah(order.totalAmount)}</strong></p>
    </div>
    <div className="order-active__side">
      {pickup && <div className="order-active__pickup">
        <Icon name="calendar" size={20} />
        <div><span>Jadwal ambil · {pickup.date}</span><strong>{pickup.range}</strong></div>
      </div>}
      <Link className="order-active__cta" href={`/customer/order/?id=${order.orderId}`}>
        Lihat detail pesanan<Icon name="arrow-right" size={16} />
      </Link>
    </div>
  </article>
}

export function HistoryRow({ order }: { order: CustomerOrder }) {
  const { name, photo } = summary(order)
  const done = order.status === 'Completed'
  const ordered = new Date(order.orderedAt)
  return <li className="order-row">
    {photo ? <Image src={photo} alt="" width={58} height={58} unoptimized /> : <span className="rp-photo-placeholder rp-photo-placeholder--thumb" style={{ width: 58, height: 58 }} role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}
    <div className="order-row__info">
      <h3>{name}</h3>
      <p className="order-row__restaurant">{restaurantName(order)}</p>
      <p className="order-row__meta">
        <time dateTime={order.orderedAt}>{day.format(ordered)}<span className="order-row__time">, {time.format(ordered)} WIB</span></time> · {orderNumber(order.orderId)}
      </p>
    </div>
    <div className="order-row__summary">
      <span className={`order-row__status${done ? '' : ' is-cancelled'}`}><Icon name={done ? 'check' : 'x'} size={14} />{orderStatus(order.status)}</span>
      <strong>{rupiah(order.totalAmount)}</strong>
    </div>
    <Link className="order-row__link" href={`/customer/order/?id=${order.orderId}`} aria-label={`Lihat detail pesanan ${orderNumber(order.orderId)}`}>
      <span>Lihat detail</span><Icon name="chevron-right" size={16} />
    </Link>
  </li>
}
