import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'

const icons = { success: 'check-circle', error: 'alert-circle', loading: 'loading', empty: 'receipt' } as const
export default function StateBlock({ variant, title, text, action, icon }: { variant: keyof typeof icons; title: string; text?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return <section className={'rp-state rp-state--' + variant} role={variant === 'error' ? 'alert' : 'status'}>
    <strong><Icon name={icon ?? icons[variant]}/>{title}</strong>{text && <p>{text}</p>}
    {variant === 'loading' && <div className="rp-skeleton" aria-hidden="true"><i/><i/></div>}
    {action && <div className="rp-state__action">{action}</div>}
  </section>
}
