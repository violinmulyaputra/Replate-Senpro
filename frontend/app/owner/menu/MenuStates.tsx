import Link from 'next/link'
import Icon from '../../ui/Icon'

export function MenuHeading({ title, lead }: { title: string; lead?: string }) {
  return <header className="op-header"><div><h1>{title}</h1>{lead && <p className="op-lead">{lead}</p>}</div></header>
}

export function MenuEmpty({ title, text, href, action }: { title: string; text?: string; href: string; action: string }) {
  return <section className="op-card op-empty">
    <span className="op-empty__icon"><Icon name="receipt" /></span>
    <h2>{title}</h2>
    {text && <p>{text}</p>}
    <Link className="rp-btn rp-btn--primary" href={href}>{action}</Link>
  </section>
}

export function MenuLoading({ children }: { children: string }) {
  return <section className="op-card rp-menu-loading" role="status">
    <strong><Icon name="loading" />{children}</strong>
    <div className="rp-menu-loading__rows" aria-hidden="true"><div><i/><i/><i/></div><div><i/><i/><i/></div></div>
  </section>
}
