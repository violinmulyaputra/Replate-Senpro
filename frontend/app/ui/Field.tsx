'use client'

import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import Icon from './Icon'

type FieldBase = { label: string; hint?: ReactNode; error?: string }

export type FieldProps = InputHTMLAttributes<HTMLInputElement> & FieldBase & {
  endAction?: ReactNode
  /** Teks pendek di dalam kolom, mis. "Rp" (kiri) atau "porsi" (kanan). */
  prefix?: string
  suffix?: string
}

function describe(id: string, extra: string | undefined, hint: unknown, error: unknown, count?: boolean) {
  return [extra, hint && `${id}-hint`, count && `${id}-count`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}

function FieldFooter({ id, hint, error, count }: { id: string; hint?: ReactNode; error?: string; count?: ReactNode }) {
  return <>
    {hint && <small className="rp-field__hint" id={`${id}-hint`}>{hint}</small>}
    {count && <small className="rp-field__count" id={`${id}-count`}>{count}</small>}
    {error && <small className="rp-field__error" role="alert" id={`${id}-error`}><Icon name="alert-circle" size={16}/>{error}</small>}
  </>
}

/** Kolom isian bersama: label, input tanpa border, awalan/akhiran opsional, petunjuk, dan pesan error. */
export default function Field({ id, label, hint, error, endAction, prefix, suffix, className = '', 'aria-describedby': description, ...input }: FieldProps) {
  const generated = useId()
  const fieldId = id ?? generated
  const affix = [prefix && 'has-prefix', suffix && 'has-suffix'].filter(Boolean).join(' ')
  return <div className="rp-field">
    <label className="rp-field__label" htmlFor={fieldId}>{label}</label>
    <div className={`rp-field__control ${affix}`.trim()}>
      {prefix && <span className="rp-field__prefix" aria-hidden="true">{prefix}</span>}
      <input {...input} id={fieldId} className={`rp-input ${className}`.trim()} aria-invalid={error ? true : input['aria-invalid']}
        aria-describedby={describe(fieldId, description, hint, error)}/>
      {suffix && <span className="rp-field__suffix" aria-hidden="true">{suffix}</span>}
      {endAction || (input.disabled && !suffix ? <Icon name="lock"/> : error && !suffix && <Icon name="alert-circle"/>)}
    </div>
    <FieldFooter id={fieldId} hint={hint} error={error}/>
  </div>
}

export type TextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & FieldBase & {
  /** Tampilkan penghitung "n / maks karakter" (butuh maxLength). */
  count?: boolean
}

/** Area teks bersama dengan gaya yang sama seperti Field, plus penghitung karakter opsional. */
export function TextAreaField({ id, label, hint, error, count, className = '', 'aria-describedby': description, ...textarea }: TextAreaFieldProps) {
  const generated = useId()
  const fieldId = id ?? generated
  const length = String(textarea.value ?? '').length
  const showCount = Boolean(count && textarea.maxLength)
  return <div className="rp-field">
    <label className="rp-field__label" htmlFor={fieldId}>{label}</label>
    <textarea {...textarea} id={fieldId} className={`rp-input ${className}`.trim()} aria-invalid={error ? true : textarea['aria-invalid']}
      aria-describedby={describe(fieldId, description, hint, error, showCount)}/>
    <FieldFooter id={fieldId} hint={hint} error={error}
      count={showCount ? `${length.toLocaleString('id-ID')} / ${textarea.maxLength!.toLocaleString('id-ID')} karakter` : undefined}/>
  </div>
}
