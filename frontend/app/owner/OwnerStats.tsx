import type { CSSProperties } from 'react'
import Icon, { type IconName } from '../ui/Icon'

export type OwnerStat = { label: string; value: string | number; unit?: string; icon?: IconName; accent?: boolean }

/**
 * Strip angka ringkasan putih dengan pemisah tipis antar kolom.
 * size "lg" untuk dashboard (angka 35, label hijau berikon), "md" untuk halaman lain (angka 28, label abu).
 */
export default function OwnerStats({ stats, size = 'md', label }: { stats: OwnerStat[]; size?: 'md' | 'lg'; label?: string }) {
  return <dl className={`op-stats op-stats--${size}`} aria-label={label} style={{ '--op-cols': stats.length } as CSSProperties}>
    {stats.map(stat => <div key={stat.label} className={stat.accent ? 'is-accent' : undefined}>
      <dt>{stat.icon && <Icon name={stat.icon} size={17} />}{stat.label}</dt>
      <dd><strong>{typeof stat.value === 'number' ? stat.value.toLocaleString('id-ID') : stat.value}</strong>{stat.unit && <span>{stat.unit}</span>}</dd>
    </div>)}
  </dl>
}
