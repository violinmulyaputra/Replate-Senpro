import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'

const icons = { success: 'check-circle', error: 'alert-circle', loading: 'loading', empty: 'receipt' } as const
export default function StateBlock({ variant, title, text, action, icon }: { variant: keyof typeof icons; title: string; text?: ReactNode; action?: ReactNode; icon?: IconName }) {
  // Status muat seragam di semua halaman: di tengah, tanpa kartu, ikon berputar di lingkaran hijau muda.
  if (variant === 'loading') return <section className="rp-loading" role="status" aria-live="polite">
    <span className="rp-loading__icon" aria-hidden="true"><Icon name={icon ?? 'loading'} size={26}/></span>
    <strong>{title}</strong>{text && <p>{text}</p>}
  </section>
  return <section className={'rp-state rp-state--' + variant} role={variant === 'error' ? 'alert' : 'status'}>
    <strong><Icon name={icon ?? icons[variant]}/>{title}</strong>{text && <p>{text}</p>}
    {action && <div className="rp-state__action">{action}</div>}
  </section>
}
