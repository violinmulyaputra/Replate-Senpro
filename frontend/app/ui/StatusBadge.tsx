import Icon from './Icon'

const statuses = {
  pending: ['Menunggu Pickup', 'clock'], completed: ['Selesai', 'check'], cancelled: ['Dibatalkan', 'x'],
  active: ['Aktif', 'check'], draft: ['Draft', 'receipt'], closed: ['Ditutup', 'lock'],
} as const
export default function StatusBadge({ status }: { status: keyof typeof statuses }) {
  const [label, icon] = statuses[status]
  return <span className={'rp-badge rp-badge--' + status}><Icon name={icon} size={16}/>{label}</span>
}
