import Image from 'next/image'
import { useState, type ChangeEvent } from 'react'
import { mediaUrl } from '../../../lib/menu-api'
import Icon from '../../ui/Icon'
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
      <Card title="Profil & branding">
        <div className="rs-media">
          <div>
            <Image className="rs-logo" unoptimized src={restaurant.logoUrl ? mediaUrl(restaurant.logoUrl) : '/Replate-logo.png'} alt="Logo restoran" width={120} height={120} />
            <label className="rs-button rs-upload">
              Unggah Logo
              <input type="file" accept={formats} onChange={event => upload(event, 'logoUrl')} />
            </label>
            <small>Rasio 1:1 disarankan.</small>
          </div>
          <div>
            <Image className="rs-cover" unoptimized src={restaurant.coverUrl ? mediaUrl(restaurant.coverUrl) : '/restaurant/cover.jpg'} alt="Foto sampul restoran" width={850} height={220} />
            <label className="rs-button rs-upload">
              Unggah Sampul
              <input type="file" accept={formats} onChange={event => upload(event, 'coverUrl')} />
            </label>
            <small>JPG/PNG/WebP • Maks. 5 MB per file.</small>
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
        <Field id="description" label="Deskripsi restoran">
          <textarea id="description" maxLength={1000} rows={4} placeholder="Tulis deskripsi restoran…"
            value={restaurant.description ?? ''} onChange={event => change('description', event.target.value || null)} />
        </Field>
        <small className="rs-count">{restaurant.description?.length ?? 0}/1000 karakter</small>
        <Field id="phone" label="Telepon (wajib)" error={errors.phone} type="tel" required minLength={6} maxLength={30}
          value={restaurant.phone} onChange={event => change('phone', event.target.value)} placeholder="Belum diisi" />
        <Field id="businessEmail" label="Email bisnis (opsional)" error={errors.businessEmail} type="email"
          value={restaurant.businessEmail ?? ''} onChange={event => change('businessEmail', event.target.value || null)} placeholder="Belum diisi" />
      </Card>
      <Card title="Kategori kuliner & tag">
        <small>Tag kuliner • Maksimal 8 tag</small>
        {restaurant.tags.length > 0 && (
          <div className="rs-tags">
            {restaurant.tags.map(item => (
              <button key={item} type="button" aria-label={`Hapus tag ${item}`} onClick={() => change('tags', restaurant.tags.filter(value => value !== item))}>
                {item}<Icon name="x" size={14} />
              </button>
            ))}
          </div>
        )}
        <Field id="tag" label="Tag baru" placeholder="Belum diisi" maxLength={40} value={tag}
          onChange={event => setTag(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addTag()
            }
          }} />
        <small>Contoh: Bakery, Kopi, Sehat</small>
        <button type="button" className="rs-button" onClick={addTag}>Tambah Tag</button>
        <small>{restaurant.tags.length}/8 tag</small>
      </Card>
    </>
  )
}
