import Badge, { type BadgeTone } from './Badge'
import type { IconName } from './Icon'

const orderStatuses: Record<string, [string, BadgeTone, IconName]> = {
  Pending: ['Menunggu diambil', 'pending', 'clock'],
  Completed: ['Selesai', 'success', 'check'],
  Cancelled: ['Dibatalkan', 'danger', 'x'],
  Preparing: ['Disiapkan', 'pending', 'clock'],
  Ready: ['Siap diambil', 'pending', 'clock'],
}

/** Status pesanan seragam untuk customer dan owner. `expired` = jadwal ambil sudah lewat tapi belum diambil. */
export default function StatusBadge({ status, expired, short }: { status: string; expired?: boolean; short?: boolean }) {
  if (expired && status === 'Pending') return <Badge tone="neutral" icon="alert-circle">{short ? 'Lewat jadwal' : 'Lewat jadwal ambil'}</Badge>
  const [label, tone, icon] = orderStatuses[status] ?? [status, 'neutral', 'info']
  return <Badge tone={tone} icon={icon}>{label}</Badge>
}

const listingStatuses: Record<string, [string, BadgeTone]> = {
  Active: ['Aktif', 'success'], Draft: ['Draft', 'neutral'], Closed: ['Ditutup', 'neutral'],
  SoldOut: ['Habis', 'pending'], Ended: ['Berakhir', 'neutral'],
}

/** Status listing surplus atau menu (aktif/nonaktif). */
export function ListingStatusBadge({ status }: { status: string }) {
  const [label, tone] = listingStatuses[status] ?? [status, 'neutral']
  return <Badge tone={tone}>{label}</Badge>
}
