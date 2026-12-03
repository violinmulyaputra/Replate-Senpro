import type { ReactNode } from 'react'

export function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="op-card rs-card">
    <div className="rs-card__intro"><h2>{title}</h2>{description && <p>{description}</p>}</div>
    <div className="rs-card__fields">{children}</div>
  </section>
}

/** Kolom isian Pengaturan memakai Field bersama (app/ui/Field). */
export { default as Field } from '../../ui/Field'

export function Toggle({ label, checked, onChange }: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="rs-toggle">
      {label}
      <span className="rs-toggle-pill" data-checked={checked}>
        <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
        <span aria-hidden="true">{checked ? 'Aktif' : 'Nonaktif'}</span>
      </span>
    </label>
  )
}
