import Image from 'next/image'
import Price from '../../../ui/Price'
import { mediaUrl, type MenuInput } from '../../../../lib/menu-api'

export default function MenuPreview({ form, restaurant, hasPrice }: { form: MenuInput; restaurant: string; hasPrice: boolean }) {
  const photo = form.photos[0] ? mediaUrl(form.photos[0]) : '/menu/veggie.jpg'
  return <section className="op-card rp-menu-stack">
    <h2>Pratinjau langsung</h2>
    <p>Pratinjau mengikuti isian. Harga surplus dan jadwal pickup diatur saat membuat listing.</p>
    <div className="op-grid-2 rp-menu-preview">
      <div>
        <strong>Marketplace customer</strong>
        <Image unoptimized loading="eager" src={photo} width={500} height={180} alt={form.photos.length ? 'Pratinjau foto marketplace' : 'Contoh foto marketplace'}/>
        <h3>{form.name || 'Nama menu'}</h3>
        <small>{restaurant}</small>
        {form.description && <small>{form.description}</small>}
        {form.dietTags.length > 0 && <small>{form.dietTags.join(' · ')}</small>}
        <small>Harga normal</small>
        {hasPrice ? <Price amount={form.normalPrice}/> : <p>Harga normal belum diisi</p>}
      </div>
      <div>
        <strong>Daftar menu owner</strong>
        <Image unoptimized loading="eager" src={photo} width={500} height={100} alt={form.photos.length ? 'Pratinjau foto daftar menu owner' : 'Contoh foto daftar menu owner'}/>
        <h3>{form.name || 'Nama menu'}</h3>
        <small>{form.category} • {form.isActive ? 'Aktif' : 'Nonaktif'}</small>
      </div>
    </div>
  </section>
}
