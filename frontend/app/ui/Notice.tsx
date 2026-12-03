import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import './notice.css'

type Tone = 'info' | 'success' | 'warning' | 'error' | 'note'
const icons: Record<Tone, IconName> = { info: 'info', success: 'check-circle', warning: 'alert-circle', error: 'alert-circle', note: 'info' }

type NoticeProps = {
  tone?: Tone
  /** Judul tebal opsional di atas isi (mis. "Alergen & preferensi diet"). */
  title?: ReactNode
  icon?: IconName
  id?: string
  /** Default: alert untuk error, status untuk lainnya. Isi null untuk catatan statis. */
  role?: 'alert' | 'status' | null
  live?: boolean
  className?: string
  children: ReactNode
}

/** Kotak pemberitahuan bersama: info/sukses (hijau), peringatan (oranye), error (merah muda), catatan (krem). */
export default function Notice({ tone = 'info', title, icon, id, role, live, className, children }: NoticeProps) {
  const resolvedRole = role === null ? undefined : role ?? (tone === 'error' ? 'alert' : 'status')
  return <div id={id} className={`rp-notice rp-notice--${tone}${className ? ` ${className}` : ''}`} role={resolvedRole} aria-live={live ? 'polite' : undefined}>
    <Icon name={icon ?? icons[tone]} size={18} />
    <div className="rp-notice__body">{title && <strong>{title}</strong>}{children}</div>
  </div>
}
