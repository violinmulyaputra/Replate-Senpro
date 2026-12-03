import Link from 'next/link'
import Icon from '../../ui/Icon'
import { TextAreaField } from '../../ui/Field'
import { Card, Field, Toggle } from './SettingsFields'
import type { ChangeRestaurant, Restaurant } from './restaurant-profile'

const times = [
  ['openingStart', 'Jam buka'],
  ['openingEnd', 'Jam tutup'],
  ['pickupStart', 'Pengambilan mulai'],
  ['pickupEnd', 'Pengambilan selesai'],
] as const

export const hourPairs = [['openingStart', 'openingEnd'], ['pickupStart', 'pickupEnd']] as const

export default function SettingsDetails({ restaurant, change, errors }: {
  restaurant: Restaurant
  change: ChangeRestaurant
  errors: Record<string, string>
}) {
  return (
    <>
      <Card title="Lokasi pengambilan" description="Alamat dan petunjuk agar pembeli tahu harus ke mana">
        <TextAreaField id="address" label="Alamat lengkap (wajib)" error={errors.address} required minLength={5} maxLength={500} rows={2} placeholder="Belum diisi"
          value={restaurant.address} onChange={event => change('address', event.target.value)} />
        <div className="rs-two rs-coordinates">
          {([['latitude', 'Latitude (opsional)', 90], ['longitude', 'Longitude (opsional)', 180]] as const).map(([key, label, limit]) => (
            <Field key={key} id={key} label={label} error={errors[key]} type="number" step="any" min={-limit} max={limit} placeholder="Belum diisi"
              value={restaurant[key] ?? ''} onChange={event => change(key, event.target.value ? Number(event.target.value) : null)} />
          ))}
        </div>
        <TextAreaField id="pickupDirections" label="Petunjuk pengambilan" maxLength={1000} rows={2} placeholder="Belum diisi"
          value={restaurant.pickupDirections ?? ''} onChange={event => change('pickupDirections', event.target.value || null)} />
      </Card>
      <Card title="Jam operasional" description="Jam dalam WIB, dipakai sebagai batas jadwal pickup">
        <div className="rs-two">
          {times.map(([key, label]) => (
            <Field key={key} id={key} label={label} error={errors[key]} type="time"
              value={restaurant[key] ?? ''} onChange={event => change(key, event.target.value || null)} />
          ))}
        </div>
        <small className="rp-field__hint">Isi kedua batas waktu atau kosongkan keduanya.</small>
        <Toggle label="Terima pesanan baru" checked={restaurant.isOpen} onChange={value => change('isOpen', value)} />
      </Card>
      <Card title="Notifikasi" description="Cara kami memberi tahu saat ada pesanan baru">
        <Toggle label="Notifikasi email" checked={restaurant.notifyEmail} onChange={value => change('notifyEmail', value)} />
        <Toggle label="Notifikasi push" checked={restaurant.notifyPush} onChange={value => change('notifyPush', value)} />
      </Card>
      <Card title="Akun & keamanan" description="Kata sandi untuk masuk ke akun pemilik">
        <Link className="rs-button rs-reset" href="/forgot-password/"><Icon name="lock" size={16} />Atur ulang kata sandi</Link>
      </Card>
    </>
  )
}
