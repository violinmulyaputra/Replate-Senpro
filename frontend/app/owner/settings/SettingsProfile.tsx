import Image from 'next/image'
import { useState, type ChangeEvent } from 'react'
import { mediaUrl } from '../../../lib/menu-api'
import Icon from '../../ui/Icon'
import { TextAreaField } from '../../ui/Field'
import { Card, Field } from './SettingsFields'
import type { ChangeRestaurant, Restaurant } from './restaurant-profile'

const formats = 'image/png,image/jpeg,image/webp'

export default function SettingsProfile({ restaurant, change, upload, errors }: {
  restaurant: Restaurant
  change: ChangeRestaurant
  upload: (event: ChangeEvent<HTMLInputElement>, key: 'logoUrl' | 'coverUrl') => void
  errors: Record<string, string>
}) {
  const [tag, setTag] = useState('')

  function addTag() {
    const value = tag.trim()
    if (value && !restaurant.tags.includes(value) && restaurant.tags.length < 8) {
      change('tags', [...restaurant.tags, value])
    }
    setTag('')
  }

  return (
    <>
      <Card title="Profil & branding" description="Logo, foto banner, dan kontak yang dilihat pembeli di halaman restoranmu">
        <div className="rs-media">
          <div>
            <strong>Logo restoran</strong>
            <Image className="rs-logo" unoptimized src={restaurant.logoUrl ? mediaUrl(restaurant.logoUrl) : '/Replate-logo.png'} alt="Logo restoran" width={120} height={120} />
            <label className="rs-button rs-upload">
              <Icon name="upload" size={16} /><span>Unggah logo</span>
              <input type="file" accept={formats} onChange={event => upload(event, 'logoUrl')} />
            </label>
            <small>Disarankan 1:1</small>
          </div>
          <div>
            <strong>Foto banner (opsional)</strong>
            {restaurant.coverUrl
              ? <Image className="rs-cover" unoptimized src={mediaUrl(restaurant.coverUrl)} alt="Foto banner restoran" width={440} height={232} />
              : <span className="rs-cover rs-cover--empty"><Icon name="store" size={20} />Banner hijau polos</span>}
            <label className="rs-button rs-upload">
              <Icon name="upload" size={16} /><span>{restaurant.coverUrl ? 'Ganti foto' : 'Unggah foto'}</span>
              <input type="file" accept={formats} onChange={event => upload(event, 'coverUrl')} />
            </label>
            <small>Tampil di sisi kanan banner halaman restoran. Tanpa foto, banner tampil hijau polos. Disarankan 16:9 · JPG, PNG, WebP · Maks. 5 MB</small>
          </div>
        </div>
        {(restaurant.logoUrl || restaurant.coverUrl) && (
          <button type="button" className="rs-text-button" onClick={() => {
            change('logoUrl', null)
            change('coverUrl', null)
          }}>Hapus foto</button>
        )}
        <Field id="name" label="Nama restoran (wajib)" error={errors.name} required minLength={2} maxLength={150}
          value={restaurant.name} onChange={event => change('name', event.target.value)} placeholder="Belum diisi" />
        <TextAreaField id="description" label="Deskripsi restoran" maxLength={1000} rows={4} count placeholder="Tulis deskripsi restoran…"
          value={restaurant.description ?? ''} onChange={event => change('description', event.target.value || null)} />
        <div className="rs-two rs-contact">
          <Field id="phone" label="Telepon (wajib)" error={errors.phone} type="tel" required minLength={6} maxLength={30}
            value={restaurant.phone} onChange={event => change('phone', event.target.value)} placeholder="Belum diisi" />
          <Field id="businessEmail" label="Email bisnis (opsional)" error={errors.businessEmail} type="email"
            value={restaurant.businessEmail ?? ''} onChange={event => change('businessEmail', event.target.value || null)} placeholder="Belum diisi" />
        </div>
      </Card>
      <Card title="Kategori kuliner & tag" description="Tag membantu pembeli menemukan restoranmu saat mencari">
        {restaurant.tags.length > 0 && (
          <div className="rs-tags">
            {restaurant.tags.map(item => (
              <button key={item} type="button" aria-label={`Hapus tag ${item}`} onClick={() => change('tags', restaurant.tags.filter(value => value !== item))}>
                {item}<Icon name="x" size={14} />
              </button>
            ))}
          </div>
        )}
        <div className="rs-tag-row">
          <Field id="tag" label="Tag baru" placeholder="Contoh: Bakery" maxLength={40} value={tag}
            onChange={event => setTag(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addTag()
              }
            }} />
          <button type="button" className="rs-button" onClick={addTag} disabled={restaurant.tags.length >= 8}><Icon name="plus" size={16} />Tambah tag</button>
        </div>
        <small>{restaurant.tags.length} dari 8 tag</small>
      </Card>
    </>
  )
}
