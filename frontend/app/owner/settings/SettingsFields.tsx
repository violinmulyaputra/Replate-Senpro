import type { InputHTMLAttributes, ReactNode } from 'react'
import Icon from '../../ui/Icon'

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="op-card rs-card"><h2>{title}</h2>{children}</section>
}

export function Field({ id, label, error, children, ...input }: InputHTMLAttributes<HTMLInputElement> & {
  id: string
  label: string
  error?: string
  children?: ReactNode
}) {
  return (
    <div className="rs-field">
      <label htmlFor={id}>{label}</label>
      <div className="rs-control">
        {children ?? (
          <input id={id} {...input} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
        )}
        {error && <Icon name="alert-circle" size={18} />}
      </div>
      {error && <small id={`${id}-error`}>{error}</small>}
    </div>
  )
}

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
