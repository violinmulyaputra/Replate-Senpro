import Image from 'next/image'
import { useRef, type ChangeEvent } from 'react'
import { mediaUrl } from '../../../../lib/menu-api'
import Icon from '../../../ui/Icon'

const MAX_PHOTOS = 8

export default function MenuPhotos({ photos, gallery, busy, uploading, invalid, onChange, onUpload }: {
  photos: string[]; gallery: string[]; busy: boolean; uploading: boolean; invalid: boolean
  onChange: (photos: string[]) => void; onUpload: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [main, ...rest] = photos
  const makePrimary = (url: string) => onChange([url, ...photos.filter(item => item !== url)].slice(0, MAX_PHOTOS))

  return <section className="rp-panel mf-card" aria-labelledby="mf-photo" aria-busy={uploading}>
    <h2 id="mf-photo">Foto menu</h2>
    <div className="mf-photo">
      <figure>
        <div className="mf-photo__main">
          {main ? <Image unoptimized src={mediaUrl(main)} fill sizes="204px" alt="Foto utama menu"/>
            : <span><Icon name="upload" size={22}/>Belum ada foto</span>}
        </div>
        {main && <figcaption><Icon name="check-circle" size={14}/>Foto utama · {photos.length} dari {MAX_PHOTOS}</figcaption>}
        {rest.length > 0 && <ul className="mf-photo__thumbs" aria-label="Foto lain">
          {rest.map((url, index) => <li key={url}>
            <button type="button" disabled={busy} onClick={() => makePrimary(url)} aria-label={`Jadikan foto ${index + 2} sebagai foto utama`}>
              <Image unoptimized src={mediaUrl(url)} fill sizes="48px" alt=""/>
            </button>
            <button type="button" className="mf-photo__remove" disabled={busy} onClick={() => onChange(photos.filter(item => item !== url))}
              aria-label={`Hapus foto ${index + 2}`}><Icon name="x" size={12}/></button>
          </li>)}
        </ul>}
      </figure>
      <div className="mf-photo__side">
        <p id="menu-photo-hint">Tambahkan 1–{MAX_PHOTOS} foto. Foto pertama menjadi foto utama.</p>
        <small>JPG, PNG, WebP · Maks. 5 MB per foto</small>
        <div className="mf-photo__actions">
          <input ref={file} type="file" hidden disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={onUpload}/>
          <button id="menu-photo-upload" type="button" className="mf-soft" disabled={busy || photos.length >= MAX_PHOTOS}
            aria-describedby={invalid ? 'menu-form-error menu-photo-hint' : 'menu-photo-hint'} data-invalid={invalid || undefined}
            onClick={() => file.current?.click()}><Icon name="upload" size={16}/>{uploading ? 'Mengunggah…' : 'Pilih foto'}</button>
          {main && <button type="button" className="mf-soft mf-soft--danger" disabled={busy} onClick={() => onChange(rest)}>
            <Icon name="trash" size={16}/>Hapus foto</button>}
        </div>
        {gallery.length > 0 && <details className="mf-gallery">
          <summary>Galeri dapur<Icon name="chevron-down" size={16}/></summary>
          <div className="mf-gallery__grid">
            {gallery.map((url, index) => <button type="button" key={url} disabled={busy} onClick={() => makePrimary(url)}>
              <Image unoptimized src={mediaUrl(url)} alt={`Foto tersimpan ${index + 1}`} width={72} height={56}/>
            </button>)}
          </div>
        </details>}
      </div>
    </div>
  </section>
}
