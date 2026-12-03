import { rupiah } from '../../../../lib/format'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { mediaUrl, type MenuInput } from '../../../../lib/menu-api'
import Icon from '../../../ui/Icon'
import Notice from '../../../ui/Notice'
import { allergenLabel } from './MenuFields'


function joinLabels(values: string[]) {
  const labels = values.map(value => allergenLabel(value).toLowerCase())
  return labels.length > 1 ? `${labels.slice(0, -1).join(', ')} dan ${labels.at(-1)}` : labels[0]
}

/** Pratinjau di kolom kanan (desktop) beserta tombol simpan; di mobile turun ke bawah form. */
export default function MenuPreview({ form, restaurant, hasPrice, actions }: { form: MenuInput; restaurant: string; hasPrice: boolean; actions: ReactNode }) {
  const photo = form.photos[0] ? mediaUrl(form.photos[0]) : null
  const name = form.name.trim() || 'Nama menu'
  return <aside className="rp-panel mf-card mf-preview" aria-labelledby="mf-preview">
    <h2 id="mf-preview">Pratinjau menu</h2>
    <p className="mf-lead">Harga surplus dan jadwal ambil diatur saat membuat listing.</p>
    {!form.isActive && <Notice tone="note" icon="eye-off" role={null}>Nonaktif · Tidak tampil untuk pembeli</Notice>}

    <h3>Tampilan marketplace</h3>
    <div className="mf-preview__card">
      <div className="mf-preview__photo">{photo ? <Image unoptimized src={photo} fill sizes="290px" alt=""/> : <Icon name="utensils" size={28}/>}</div>
      <div className="mf-preview__body">
        <small>{restaurant}</small>
        <strong>{name}</strong>
        {form.description && <p>{form.description}</p>}
        {form.dietTags.length > 0 && <span className="mf-preview__diet">{form.dietTags.join(' · ')}</span>}
        {form.allergens.length > 0 && <span>Mengandung {joinLabels(form.allergens)}</span>}
        <span>Harga normal</span>
        <b className={hasPrice ? undefined : 'is-empty'}>{hasPrice ? rupiah(form.normalPrice) : 'Belum diisi'}</b>
      </div>
    </div>

    <h3>Daftar menu mitra</h3>
    <div className="mf-preview__row">
      <span className="mf-preview__thumb">{photo ? <Image unoptimized src={photo} fill sizes="40px" alt=""/> : <Icon name="utensils" size={16}/>}</span>
      <div><strong>{name}</strong><small>{form.category} · {form.isActive ? 'Aktif' : 'Nonaktif'}</small></div>
    </div>
    <div className="mf-actions">{actions}</div>
  </aside>
}
