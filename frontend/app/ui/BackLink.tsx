import Link from 'next/link'
import Icon from './Icon'
import './back-link.css'

type BackLinkProps = {
  label: string
  /** Label pendek di layar sempit, mis. "Kembali". */
  short?: string
  /** plain: teks hijau · soft: tombol hijau muda (form owner). */
  tone?: 'plain' | 'soft'
  className?: string
} & ({ href: string; onClick?: never } | { href?: never; onClick: () => void })

/** Tautan "← kembali" bersama untuk halaman detail dan form. */
export default function BackLink({ label, short, tone = 'plain', className, href, onClick }: BackLinkProps) {
  const classes = `rp-back rp-back--${tone}${className ? ` ${className}` : ''}`
  const content = <><Icon name="arrow-left" size={16} />{short
    ? <><span className="rp-back__long">{label}</span><span className="rp-back__short">{short}</span></>
    : label}</>
  return href
    ? <Link className={classes} href={href} aria-label={short ? label : undefined}>{content}</Link>
    : <button type="button" className={classes} onClick={onClick} aria-label={short ? label : undefined}>{content}</button>
}
