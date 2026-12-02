'use client'

import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import Icon from './Icon'

export type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; endAction?: ReactNode }
export default function Field({ id, label, hint, error, endAction, className = '', 'aria-describedby': description, ...input }: FieldProps) {
  const generated = useId()
  const fieldId = id ?? generated
  const describedBy = [description, hint && fieldId + '-hint', error && fieldId + '-error'].filter(Boolean).join(' ')
  return <div className="rp-field">
    <label className="rp-field__label" htmlFor={fieldId}>{label}</label>
    <div className="rp-field__control">
      <input {...input} id={fieldId} className={'rp-input ' + className} aria-invalid={error ? true : input['aria-invalid']} aria-describedby={describedBy || undefined}/>
      {endAction || (input.disabled ? <Icon name="lock"/> : error && <Icon name="alert-circle"/>)}
    </div>
    {hint && <small className="rp-field__hint" id={fieldId + '-hint'}>{hint}</small>}
    {error && <small className="rp-field__error" role="alert" id={fieldId + '-error'}><Icon name="alert-circle" size={16}/>{error}</small>}
  </div>
}
