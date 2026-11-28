export const metadata = { title: 'Detail Pesanan · Replate', description: 'Detail Pesanan di Replate.' }

import Orders from '../orders/Orders'
import '../customer-shell.css'
import '../orders/orders.css'
import './order-status.css'

export default function Page() {
  return <Orders detail />
}
