import type { ReactNode } from 'react'
import Icon, { type IconName } from './Icon'
import './empty-state.css'

export type EmptyStateProps = {
  icon?: IconName
  title: string
  text?: ReactNode
  action?: ReactNode
  tone?: 'empty' | 'error'
  id?: string
  /** fill: di tengah layar (halaman kosong total) · section: blok sedang · compact: di bawah filter/konten lain. */
  size?: 'fill' | 'section' | 'compact'
  className?: string
}

/**
 * Status kosong / gagal / belum masuk untuk seluruh aplikasi: di tengah, tanpa kartu, ikon di lingkaran hijau muda,
 * judul, teks abu, dan satu tombol pil (`.rp-pill`). OwnerState dan CustomerState hanya memberi ukuran bawaan.
 */
export default function EmptyState({ icon = 'receipt', title, text, action, tone = 'empty', id, size = 'section', className }: EmptyStateProps) {
  const classes = ['rp-empty-state', `rp-empty-state--${size}`, tone === 'error' && 'rp-empty-state--error', className].filter(Boolean).join(' ')
  return <section className={classes} role={tone === 'error' ? 'alert' : 'status'} aria-labelledby={id}>
    <span className="rp-empty-state__icon" aria-hidden="true"><Icon name={tone === 'error' ? 'alert-circle' : icon} size={28} /></span>
    <h2 id={id}>{title}</h2>
    {text && <p>{text}</p>}
    {action && <div className="rp-empty-state__action">{action}</div>}
  </section>
}
