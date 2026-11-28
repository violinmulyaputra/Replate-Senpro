import Image from 'next/image'
import type { CustomerOrder } from '../../../lib/customer-api'
import { mediaUrl } from '../../../lib/menu-api'
import { orderDate, orderStatus } from '../../../lib/order-api'
import Icon from '../../ui/Icon'
import StatusBadge from '../../ui/StatusBadge'

const pickupDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
})

export function pickupWindow(order: CustomerOrder) {
  if (order.pickupStart && order.pickupEnd) {
    const start = new Date(order.pickupStart)
    const end = new Date(order.pickupEnd)
    if (start <= end) return pickupDate.formatRange(start, end) + ' WIB'
  }
  const time = order.estimatedPickupAt ?? order.pickupStart ?? order.pickupEnd
  return time && Number.isFinite(Date.parse(time)) ? orderDate(time) : null
}

export function restaurantName(order: CustomerOrder) {
  return order.restaurant?.name || order.restaurantName || 'Restoran'
}

export function OrderBadge({ status }: { status: string }) {
  if (status === 'Completed') return <StatusBadge status="completed" />
  if (status === 'Cancelled') return <StatusBadge status="cancelled" />
  if (status === 'Pending') return <StatusBadge status="pending" />
  return <span className="rp-badge rp-badge--pending"><Icon name="clock" size={16} />{orderStatus(status)}</span>
}

export function OrderItem({ item }: { item: CustomerOrder['items'][number] }) {
  return <div className="customer-order-item">
    <Image src={item.photoUrl ? mediaUrl(item.photoUrl) : '/restaurant/cover.jpg'} width={64} height={64} alt="" unoptimized />
    <div>
      <strong>{item.menuName}</strong>
      <small>{item.quantity} porsi</small>
    </div>
  </div>
}

