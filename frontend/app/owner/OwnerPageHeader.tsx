import type { ReactNode } from 'react'

/** Judul halaman owner (desain pen.dev "Ruang mitra"): judul besar, keterangan abu, aksi di kanan. */
export default function OwnerPageHeader({ title, lead, action, aside }: { title: string; lead?: ReactNode; action?: ReactNode; aside?: ReactNode }) {
  return <header className="op-title">
    <div className="op-title__text">
      <h1>{title}</h1>
      {lead && <p>{lead}</p>}
      {aside}
    </div>
    {action && <div className="op-title__action">{action}</div>}
  </header>
}
