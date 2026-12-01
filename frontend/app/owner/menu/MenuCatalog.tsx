import Image from 'next/image'
import Link from 'next/link'
import Field from '../../ui/Field'
import { mediaUrl, type Menu, type Production } from '../../../lib/menu-api'

const number = new Intl.NumberFormat('id-ID')
const fallbacks: Record<string, string> = {
  'Nasi & Lauk': '/menu/chicken.jpg',
  'Roti & Pastry': '/menu/pastry.jpg',
  Minuman: '/menu/coffee.jpg',
}

export function MenuMetrics({ items }: { items: [string, number, string?][] }) {
  return <dl className="rp-menu-metrics">{items.map(([label, value, unit]) =>
    <div key={label}><dt>{label}</dt><dd>{number.format(value)} {unit && <span>{unit}</span>}</dd></div>
  )}</dl>
}

export function MenuControls({ date, search, category, categories, disabled, onDate, onSearch, onCategory, onReload }: {
  date: string; search: string; category: string; categories: string[]; disabled: boolean
  onDate: (value: string) => void; onSearch: (value: string) => void; onCategory: (value: string) => void; onReload: () => void
}) {
  return <div className="rp-menu-controls">
    <div className="rp-menu-date">
      <Field label="Tanggal produksi" type="date" value={date} disabled={disabled} onChange={event => onDate(event.target.value)} />
      <button className="rp-btn rp-btn--secondary" disabled={disabled} onClick={onReload}>Muat ulang</button>
    </div>
    <Field label="Pencarian menu" type="search" value={search} placeholder="Cari nama menu atau kategori…" onChange={event => onSearch(event.target.value)} />
    <div className="rp-menu-filters" role="group" aria-label="Filter kategori">{['', ...categories].map(item =>
      <button type="button" className="op-chip" aria-pressed={category === item} key={item} onClick={() => onCategory(item)}>{item || 'Semua'}</button>
    )}</div>
    <Link className="rp-btn rp-btn--primary" href="/owner/menu/new/">Tambah menu</Link>
  </div>
}

export default function MenuCatalog({ menus, production, busy, onRecord }: {
  menus: Menu[]; production: Production[]; busy: boolean; onRecord: (menu: Menu, trigger: HTMLButtonElement) => void
}) {
  const byMenu = new Map(production.map(record => [record.menuId, record]))
  return <section className="op-card rp-menu-list">
    <h2>Daftar menu</h2>
    {menus.length === 0 && <p>Belum ada menu yang sesuai dengan pencarian.</p>}
    <div className="op-row-list">
    {menus.map(menu => {
      const record = byMenu.get(menu.menuId)
      const photo = menu.photos[0] ? mediaUrl(menu.photos[0]) : fallbacks[menu.category] ?? '/menu/veggie.jpg'
      return <article className="op-row" key={menu.menuId}>
        <div className="rp-menu-item">
          <Image unoptimized src={photo} alt="" width={64} height={64} />
          <div><h3>{menu.name}</h3><small className="op-meta">{menu.category}</small>
            <span className={`rp-badge ${menu.isActive ? 'rp-badge--active' : 'rp-badge--closed'}`}>{menu.isActive ? 'Aktif' : 'Nonaktif'}</span>
          </div>
        </div>
        <MenuMetrics items={[
          ['Diproduksi', record?.producedQuantity ?? 0],
          ['Terjual', record?.soldQuantity ?? 0],
          ['Surplus', record?.surplusQuantity ?? 0],
        ]}/>
        <div className="rp-menu-actions">
          <button type="button" className={`rp-btn ${menu.isActive ? 'rp-btn--primary' : 'rp-btn--secondary'}`} aria-label={`Catat produksi ${menu.name}`} disabled={busy} onClick={event => onRecord(menu, event.currentTarget)}>Catat produksi</button>
          <Link className="rp-btn rp-btn--ghost" href={`/owner/menu/new/?edit=${menu.menuId}`} aria-label={`Ubah menu ${menu.name}`}>Ubah</Link>
        </div>
      </article>
    })}
    </div>
  </section>
}
