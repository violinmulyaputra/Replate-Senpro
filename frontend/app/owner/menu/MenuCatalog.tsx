import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import Field from '../../ui/Field'
import Icon from '../../ui/Icon'
import Badge from '../../ui/Badge'
import OwnerState from '../OwnerState'
import { mediaUrl, type Menu, type Production } from '../../../lib/menu-api'

const number = new Intl.NumberFormat('id-ID')
export function MenuMetrics({ items }: { items: [string, number, string?][] }) {
  return <dl className="rp-menu-metrics">{items.map(([label, value, unit]) =>
    <div key={label}><dt>{label}</dt><dd>{number.format(value)} {unit && <span>{unit}</span>}</dd></div>
  )}</dl>
}

export function MenuControls({ date, search, disabled, onDate, onSearch, onReload }: {
  date: string; search: string; disabled: boolean
  onDate: (value: string) => void; onSearch: (value: string) => void; onReload: () => void
}) {
  return <div className="rp-menu-controls">
    <div className="rp-menu-date">
      <Field label="Tanggal produksi" type="date" value={date} disabled={disabled} onChange={event => onDate(event.target.value)} />
      <button className="rp-btn rp-btn--secondary" disabled={disabled} onClick={onReload}>Muat ulang</button>
    </div>
    <Field label="Pencarian menu" type="search" value={search} placeholder="Cari nama menu atau kategori…" onChange={event => onSearch(event.target.value)} />
  </div>
}

/** Chip kategori satu baris (bisa digeser), ditaruh di bawah judul "Daftar menu" seperti desain. */
export function MenuCategories({ category, categories, onCategory }: { category: string; categories: string[]; onCategory: (value: string) => void }) {
  return <div className="rp-menu-filters" role="group" aria-label="Filter kategori">{['', ...categories].map(item =>
    <button type="button" className="op-chip" aria-pressed={category === item} key={item} onClick={() => onCategory(item)}>{item || 'Semua'}</button>
  )}</div>
}

export default function MenuCatalog({ menus, production, busy, onRecord, filters, editingId, form, onReset }: {
  menus: Menu[]; production: Production[]; busy: boolean; onRecord: (menu: Menu, trigger: HTMLButtonElement) => void; filters?: ReactNode
  /** Menu yang sedang dicatat produksinya; formnya dirender tepat di bawah barisnya. */
  editingId?: number; form?: ReactNode
  /** Mengosongkan pencarian dan kategori saat tidak ada menu yang cocok. */
  onReset?: () => void
}) {
  const byMenu = new Map(production.map(record => [record.menuId, record]))
  return <section className="rp-menu-list" aria-labelledby="menu-list-title">
    <div className="rp-menu-list__head"><h2 id="menu-list-title">Daftar menu</h2><span className="op-meta">{menus.length} menu · {menus.filter(menu => menu.isActive).length} aktif</span></div>
    {filters}
    {menus.length === 0 ? <OwnerState compact icon="search" title="Tidak ada menu yang cocok" text="Coba kata pencarian atau kategori lain."
      action={onReset && <button type="button" className="rp-pill" onClick={onReset}><Icon name="refresh" size={16} />Reset filter</button>} /> :
    <div className="rp-menu-grid"><div className="rp-menu-table-head"><span>Menu</span><span>Status</span><span>Diproduksi</span><span>Terjual</span><span>Surplus</span><span>Tindakan</span></div>
    {menus.map(menu => {
      const record = byMenu.get(menu.menuId)
      const photo = menu.photos[0]
      const isEditing = menu.menuId === editingId
      const row = <article className="rp-menu-card" data-active={menu.isActive} key={menu.menuId}>
        <div className="rp-menu-card__photo">
          {photo ? <Image src={mediaUrl(photo)} unoptimized alt="" fill sizes="(max-width: 760px) 100vw, 320px" /> : <span className="rp-photo-placeholder" role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}

        </div>
        <div className="rp-menu-card__body">
          <div><h3>{menu.name}</h3><small>{menu.category}</small></div><Badge tone={menu.isActive ? 'success' : 'neutral'}>{menu.isActive ? 'Aktif' : 'Nonaktif'}</Badge>
          <MenuMetrics items={[
            ['Diproduksi', record?.producedQuantity ?? 0],
            ['Terjual', record?.soldQuantity ?? 0],
            ['Surplus', record?.surplusQuantity ?? 0],
          ]}/>
          <div className="rp-menu-actions">
            <button type="button" className={`rp-btn rp-btn--secondary${isEditing ? ' rp-menu-cancel' : ''}`} aria-label={isEditing ? `Batal edit catatan ${menu.name}` : `${record ? 'Ubah catatan produksi' : 'Catat produksi'} ${menu.name}`}
              aria-expanded={isEditing} disabled={busy} onClick={event => onRecord(menu, event.currentTarget)}>{isEditing ? <><Icon name="x" size={14} />Batal edit</> : record ? 'Ubah catatan' : 'Catat produksi'}</button>
            <Link className="rp-btn rp-btn--ghost" href={`/owner/menu/new/?edit=${menu.menuId}`} aria-label={`Ubah menu ${menu.name}`}>Edit menu</Link>
          </div>
        </div>
      </article>
      return isEditing && form ? <div className="rp-menu-editing" key={menu.menuId}>{row}{form}</div> : row
    })}
    </div>}
  </section>
}
