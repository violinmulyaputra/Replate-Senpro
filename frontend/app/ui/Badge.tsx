import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import './badge.css'

export type BadgeTone = 'pending' | 'success' | 'neutral' | 'danger' | 'surface' | 'discount'

type BadgeProps = {
  tone?: BadgeTone
  icon?: IconName
  /** Label pendek untuk layar sempit, mis. "Data kurang". */
  short?: string
  className?: string
  children: ReactNode
}

/** Label status bersama. Nada tetap: menunggu (oranye), sukses/aktif (hijau), netral (abu), batal (merah muda),
 *  surface (putih di atas latar hijau), diskon (oranye muda). */
export default function Badge({ tone = 'neutral', icon, short, className, children }: BadgeProps) {
  return <span className={`rp-badge rp-badge--${tone}${className ? ` ${className}` : ''}`}>
    {icon && <Icon name={icon} size={14} />}
    {short ? <><span className="rp-badge__long">{children}</span><span className="rp-badge__short">{short}</span></> : children}
  </span>
}
