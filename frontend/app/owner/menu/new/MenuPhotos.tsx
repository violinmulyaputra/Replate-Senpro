import Image from 'next/image'
import { useRef, type ChangeEvent } from 'react'
import { mediaUrl } from '../../../../lib/menu-api'

export const samples = [
  ['Veggie Bowl', '/menu/veggie.jpg'],
  ['Ayam Panggang', '/menu/chicken.jpg'],
  ['Croissant Box', '/menu/pastry.jpg'],
  ['Cold Brew', '/menu/coffee.jpg'],
] as const

export default function MenuPhotos({ photos, gallery, busy, uploading, invalid, onChange, onUpload, onSample, onExample }: {
  photos: string[]; gallery: string[]; busy: boolean; uploading: boolean; invalid: boolean
  onChange: (photos: string[]) => void; onUpload: (event: ChangeEvent<HTMLInputElement>) => void
  onSample: (url: string) => void; onExample: () => void
}) {
  const file = useRef<HTMLInputElement>(null)
  function makePrimary(url: string) {
    onChange([url, ...photos.filter(item => item !== url)].slice(0, 8))
  }

  function movePhoto(index: number) {
    const adjacent = index === 0 ? 1 : index - 1
    const next = [...photos]
    next[index] = photos[adjacent]
    next[adjacent] = photos[index]
    onChange(next)
  }

  return <section className="op-card rp-menu-stack" aria-busy={uploading}>
    <h2>Foto menu</h2>
    <p id="menu-photo-hint">Minimal 1, maksimal 8 foto. JPG/PNG/WebP, maksimal 5 MB per foto. Foto pertama menjadi foto utama.</p>
    {photos.length === 0 ? <div className="rp-menu-photo-empty">Belum ada foto</div>
      : <div className="rp-menu-photo-grid">{photos.map((url, index) => <div key={url}>
        <Image unoptimized src={mediaUrl(url)} width={320} height={240} alt={index === 0 ? 'Foto utama menu' : `Foto menu ${index + 1}`}/>
        <button className="rp-btn rp-btn--secondary" type="button" disabled={busy || photos.length === 1}
          onClick={() => movePhoto(index)} aria-label={`Pindah foto ${index + 1} ke ${index === 0 ? 'kanan' : 'kiri'}`}>
          {photos.length === 1 ? 'Foto utama' : index === 0 ? 'Pindah ke kanan' : 'Pindah ke kiri'}</button>
        <button className="rp-btn rp-btn--secondary" type="button" disabled={busy}
          onClick={() => onChange(photos.filter(item => item !== url))}>Hapus foto {index + 1}</button>
      </div>)}</div>}
    <input ref={file} type="file" hidden disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={onUpload}/>
    <button id="menu-photo-upload" type="button" className="rp-btn rp-btn--secondary" disabled={busy}
      aria-describedby={invalid ? 'menu-form-error menu-photo-hint' : 'menu-photo-hint'}
      onClick={() => file.current?.click()}>{uploading ? 'Mengunggah foto…' : 'Pilih foto menu'}</button>
    <small>{photos.length}/8 foto</small>
    <details>
      <summary>Galeri dapur dan contoh foto</summary>
      <div className="rp-menu-gallery">
        {gallery.map((url, index) => <button type="button" key={url} disabled={busy}
          onClick={() => makePrimary(url)}><Image unoptimized src={mediaUrl(url)} alt={`Pilih foto tersimpan ${index + 1}`} width={68} height={55}/></button>)}
        {samples.map(([name, url]) => <button type="button" key={url} disabled={busy} onClick={() => onSample(url)}>
          <Image unoptimized src={url} alt="" width={68} height={55}/><small>{name}</small>
        </button>)}
      </div>
      <button className="rp-btn rp-btn--secondary" type="button" disabled={busy} onClick={onExample}>Isi contoh cepat</button>
    </details>
  </section>
}
