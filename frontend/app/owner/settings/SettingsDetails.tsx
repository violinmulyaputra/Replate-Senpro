import Link from 'next/link'
import { Card, Field, Toggle } from './SettingsFields'
import type { ChangeRestaurant, Restaurant } from './restaurant-profile'

const times = [
  ['openingStart', 'Jam buka'],
  ['openingEnd', 'Jam tutup'],
  ['pickupStart', 'Pickup mulai'],
  ['pickupEnd', 'Pickup selesai'],
] as const

export const hourPairs = [['openingStart', 'openingEnd'], ['pickupStart', 'pickupEnd']] as const

export default function SettingsDetails({ restaurant, change, errors }: {
  restaurant: Restaurant
  change: ChangeRestaurant
  errors: Record<string, string>
}) {
  return (
    <>
      <Card title="Lokasi & titik pengambilan">
        <Field id="address" label="Alamat lengkap (wajib)" error={errors.address}>
          <textarea id="address" className="rs-address" required minLength={5} maxLength={500} rows={1} placeholder="Belum diisi"
            aria-invalid={errors.address ? true : undefined} aria-describedby={errors.address ? 'address-error' : undefined}
            value={restaurant.address} onChange={event => change('address', event.target.value)} />
        </Field>
        <div className="rs-two rs-coordinates">
          {([['latitude', 'Latitude (opsional)', 90], ['longitude', 'Longitude (opsional)', 180]] as const).map(([key, label, limit]) => (
            <Field key={key} id={key} label={label} error={errors[key]} type="number" step="any" min={-limit} max={limit} placeholder="Belum diisi"
              value={restaurant[key] ?? ''} onChange={event => change(key, event.target.value ? Number(event.target.value) : null)} />
          ))}
        </div>
        <Field id="pickupDirections" label="Petunjuk pickup">
          <textarea id="pickupDirections" className="rs-address" maxLength={1000} rows={1} placeholder="Belum diisi"
            value={restaurant.pickupDirections ?? ''} onChange={event => change('pickupDirections', event.target.value || null)} />
        </Field>
        <small>Petunjuk membantu pembeli menemukan titik pengambilan.</small>
      </Card>
      <Card title="Jam operasional & pickup">
        <div className="rs-two">
          {times.map(([key, label]) => (
            <Field key={key} id={key} label={label} error={errors[key]} type="time"
              value={restaurant[key] ?? ''} onChange={event => change(key, event.target.value || null)} />
          ))}
        </div>
        <small>Waktu dalam WIB. Isi kedua batas jam atau kosongkan keduanya.</small>
        <Toggle label="Aktif menerima pesanan" checked={restaurant.isOpen} onChange={value => change('isOpen', value)} />
      </Card>
      <Card title="Preferensi notifikasi">
        <Toggle label="Notifikasi email" checked={restaurant.notifyEmail} onChange={value => change('notifyEmail', value)} />
        <Toggle label="Notifikasi push" checked={restaurant.notifyPush} onChange={value => change('notifyPush', value)} />
      </Card>
      <Card title="Akun & keamanan">
        <Link className="rs-reset" href="/forgot-password/">Atur ulang kata sandi</Link>
      </Card>
    </>
  )
}
