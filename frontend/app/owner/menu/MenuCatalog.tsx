import Image from 'next/image'
import Link from 'next/link'
import Field from '../../ui/Field'
import Select from '../../ui/Select'
import { mediaUrl, type Menu, type Production } from '../../../lib/menu-api'

const number = new Intl.NumberFormat('id-ID')
const fallbacks: Record<string, string> = {
  'Nasi & Lauk': '/menu/chicken.jpg',
  'Roti & Pastry': '/menu/pastry.jpg',
  Minuman: '/menu/coffee.jpg',
}

export function MenuMetrics({ items }: { items: [string, number, string?][] }) {
  return <dl className="rp-menu-metrics">{items.map(([label, value, unit]) =>
    <div key={label}><dt>{label}</dt><dd>{number.format(value)}</dd>{unit && <span>{unit}</span>}</div>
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
    <Link className="rp-btn rp-btn--primary" href="/owner/menu/new/">Tambah Menu</Link>
    {categories.length > 0 && <details>
      <summary>Filter kategori{category && ` · ${category}`}</summary>
      <Select label="Kategori menu" hideLabel value={category} onChange={onCategory} options={[{ value: '', label: 'Semua' }, ...categories.map(item => ({ value: item, label: item }))]} />
    </details>}
  </div>
}

export default function MenuCatalog({ menus, production, busy, onRecord }: {
  menus: Menu[]; production: Production[]; busy: boolean; onRecord: (menu: Menu, trigger: HTMLButtonElement) => void
}) {
  const byMenu = new Map(production.map(record => [record.menuId, record]))
  return <section className="op-card rp-menu-list">
    <h2>Daftar menu</h2>
    {menus.length === 0 && <p>Belum ada menu yang sesuai dengan pencarian.</p>}
    {menus.map(menu => {
      const record = byMenu.get(menu.menuId)
      const photo = menu.photos[0] ? mediaUrl(menu.photos[0]) : fallbacks[menu.category] ?? '/menu/veggie.jpg'
      return <article key={menu.menuId}>
        <div className="rp-menu-item">
          <Image unoptimized src={photo} alt="" width={64} height={64} />
          <div><h3>{menu.name}</h3><small>{menu.category}</small>
            <small className={menu.isActive ? 'rp-menu-active' : undefined}>{menu.isActive ? 'Aktif' : 'Nonaktif'}</small>
          </div>
        </div>
        <MenuMetrics items={[
          ['Diproduksi', record?.producedQuantity ?? 0],
          ['Terjual', record?.soldQuantity ?? 0],
          ['Surplus', record?.surplusQuantity ?? 0],
        ]}/>
        <div className="rp-menu-actions">
          <Link className="rp-btn rp-btn--secondary" href={`/owner/menu/new/?edit=${menu.menuId}`} aria-label={`Ubah Menu ${menu.name}`}>Ubah Menu</Link>
          <button type="button" className={`rp-btn rp-btn--primary ${menu.isActive ? '' : 'rp-menu-tint'}`} aria-label={`Catat Produksi ${menu.name}`} disabled={busy} onClick={event => onRecord(menu, event.currentTarget)}>Catat Produksi</button>
        </div>
      </article>
    })}
  </section>
}
