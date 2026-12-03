import type { ReactNode } from 'react'
import Icon from './Icon'
import './stepper.css'

type StepperProps = {
  value: number
  max: number
  min?: number
  onDecrease: () => void
  onIncrease: () => void
  /** Nama item untuk label tombol, mis. "Kurangi Sandwich". */
  itemName?: string
  /** Label grup (aria-label) atau id elemen label (labelledBy). */
  label?: string
  labelledBy?: string
  disabled?: boolean
  /** Pengganti angka saat sedang memproses, mis. "…". */
  display?: ReactNode
  /** soft: tombol bulat abu/hijau muda · plain: transparan di atas pil putih · inverse: putih di atas hijau. */
  tone?: 'soft' | 'plain' | 'inverse'
  size?: 'md' | 'sm'
  /** Jika diisi, angka bisa diketik langsung. */
  input?: { id: string; onChange: (value: number) => void; invalid?: boolean; describedBy?: string }
}

/** Pemilih jumlah (−/angka/+) bersama untuk kartu marketplace, keranjang, detail menu, dan form listing. */
export default function Stepper({
  value, max, min = 1, onDecrease, onIncrease, itemName, label, labelledBy, disabled,
  display, tone = 'soft', size = 'md', input,
}: StepperProps) {
  const suffix = itemName ? ` ${itemName}` : ''
  return <div className={`rp-stepper rp-stepper--${tone} rp-stepper--${size}`} role="group" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy}>
    <button type="button" aria-label={`Kurangi${suffix}`} disabled={disabled || value <= min} onClick={onDecrease}><Icon name="minus" size={size === 'sm' ? 16 : 18} /></button>
    {input
      ? <input id={input.id} type="number" inputMode="numeric" min={min} max={max} value={value} disabled={disabled}
        aria-invalid={input.invalid || undefined} aria-describedby={input.describedBy} aria-label={`Jumlah${suffix}`}
        onChange={event => input.onChange(Number(event.target.value))} />
      : <output aria-live="polite" aria-label={`Jumlah${suffix}`}>{display ?? value}</output>}
    <button type="button" aria-label={`Tambah${suffix}`} disabled={disabled || value >= max} onClick={onIncrease}><Icon name="plus" size={size === 'sm' ? 16 : 18} /></button>
  </div>
}
