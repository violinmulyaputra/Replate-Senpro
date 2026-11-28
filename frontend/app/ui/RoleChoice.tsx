'use client'

import { useId } from 'react'
import Icon, { type IconName } from './Icon'

export type RoleOption<T extends string> = { value: T; label: string; description?: string; icon?: IconName }
export default function RoleChoice<T extends string>({ value, onChange, options, label = 'Pilih peran', name, disabled }: {
  value: T | null; onChange: (value: T) => void; options: readonly RoleOption<T>[]; label?: string; name?: string; disabled?: boolean
}) {
  const id = useId()
  return <fieldset className="rp-role" disabled={disabled}><legend>{label}</legend><div>{options.map(option =>
    <label key={option.value}><Icon name={option.icon ?? (option.value === 'RestaurantOwner' ? 'store' : 'bag')}/>
      <span><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
      <input type="radio" name={name ?? id} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)}/>
    </label>)}</div></fieldset>
}
