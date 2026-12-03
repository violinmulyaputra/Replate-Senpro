'use client'

import Image from 'next/image'
import Link from 'next/link'
import OwnerPageHeader from '../OwnerPageHeader'
import { mediaUrl } from '../../../lib/menu-api'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import Icon from '../../ui/Icon'
import Badge from '../../ui/Badge'
import Notice from '../../ui/Notice'
import StateBlock from '../../ui/StateBlock'
import OwnerState from '../OwnerState'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'
import MenuShell from '../menu/MenuShell'
import SettingsDetails, { hourPairs } from './SettingsDetails'
import SettingsProfile from './SettingsProfile'
import { empty, request, token, type Restaurant } from './restaurant-profile'

const requiredErrors: Record<string, string> = {
  name: 'Nama restoran wajib diisi.',
  phone: 'Telepon wajib diisi.',
  address: 'Alamat lengkap wajib diisi.',
}

export default function RestaurantSettings() {
  const { restaurant: shared, status, refresh, setRestaurant: updateSharedRestaurant } = useOwnerRestaurant()
  const [bearer, setBearer] = useState<string | null>(null)
  const [restaurant, setRestaurant] = useState<Restaurant>(empty)
  const [saved, setSaved] = useState<Restaurant>(empty)
  const loading = status === 'loading'
  const loadError = status === 'error'
  const [busy, setBusy] = useState<'upload' | 'save' | null>(null)
  const [notice, setNotice] = useState<{ text: string; success?: boolean } | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (status !== 'ready') return
    void Promise.resolve().then(() => {
      setBearer(token())
      setRestaurant(shared ?? empty)
      setSaved(shared ?? empty)
    })
  }, [shared, status])

  function change<K extends keyof Restaurant>(key: K, value: Restaurant[K]) {
    setRestaurant(current => ({ ...current, [key]: value }))
    if (notice?.success) setNotice(null)
    const pair = hourPairs.find(keys => keys.some(field => field === key))
    setErrors(current => {
      const next = { ...current }
      for (const field of pair ?? [key]) delete next[field]
      return next
    })
  }

  async function upload(event: ChangeEvent<HTMLInputElement>, key: 'logoUrl' | 'coverUrl') {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file || !bearer) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice({ text: 'Format atau ukuran foto salah. Gunakan JPG, PNG, atau WebP maksimal 5 MB.' })
      input.value = ''
      return
    }
    setBusy('upload')
    setNotice(null)
    try {
      const result = await request<{ url: string }>('/api/owner/media', bearer, {
        method: 'POST', headers: { 'Content-Type': file.type }, body: file,
      })
      change(key, result.url)
    } catch {
      setNotice({ text: 'Unggah foto gagal. Coba lagi.' })
    } finally {
      setBusy(null)
      input.value = ''
    }
  }

  function showInvalid(event: FormEvent<HTMLFormElement>) {
    const field = event.target
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return
    event.preventDefault()
    if (field === event.currentTarget.querySelector('input:invalid, textarea:invalid')) field.focus()
    const missing = field.validity.valueMissing && requiredErrors[field.id]
    setErrors(current => ({ ...current, [field.id]: missing || field.validationMessage }))
    const hasMissing = [...event.currentTarget.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[required]:invalid')]
      .some(input => input.validity.valueMissing)
    setNotice({ text: hasMissing
      ? 'Lengkapi nama restoran, telepon, dan alamat.'
      : 'Periksa kembali isian yang ditandai.' })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!bearer || busy) return

    const missingHours = hourPairs.flatMap(([start, end]) => {
      if (Boolean(restaurant[start]) === Boolean(restaurant[end])) return []
      return [restaurant[start] ? end : start]
    })
    if (missingHours.length) {
      setErrors(Object.fromEntries(missingHours.map(key => [key, 'Isi kedua batas jam.'])))
      setNotice({ text: 'Isi kedua batas jam, atau kosongkan keduanya.' })
      event.currentTarget.querySelector<HTMLElement>(`#${missingHours[0]}`)?.focus()
      return
    }

    setBusy('save')
    setErrors({})
    setNotice(null)
    try {
      const { restaurantId, ...body } = restaurant
      const result = await request<Restaurant>(
        restaurantId ? `/api/owner/restaurants/${restaurantId}` : '/api/owner/restaurants',
        bearer,
        { method: restaurantId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      )
      setRestaurant(result)
      setSaved(result)
      updateSharedRestaurant(result)
      setNotice({ text: 'Perubahan restoran berhasil disimpan.', success: true })
    } catch {
      setNotice({ text: 'Perubahan restoran belum dapat disimpan. Coba lagi.' })
    } finally {
      setBusy(null)
    }
  }

  const creating = !loading && !loadError && !!bearer && !saved.restaurantId
  const dirty = JSON.stringify(restaurant) !== JSON.stringify(saved)

  return (
    <MenuShell restaurant={saved.name} location={saved.address || undefined} active="settings">
      <div className="op-page rs-page">
        <OwnerPageHeader title="Pengaturan restoran" />
        {!loading && saved.restaurantId && <section className="rs-summary" aria-label="Pratinjau profil restoran">
          {saved.logoUrl ? <Image src={mediaUrl(saved.logoUrl)} alt="" width={44} height={44} unoptimized /> : <span className="rs-summary__avatar">{saved.name.charAt(0).toUpperCase()}</span>}
          <div><strong>{saved.name}</strong><p>{saved.address}</p></div>
          <Badge className="rs-summary__status" tone={saved.isOpen ? 'surface' : 'neutral'} icon={saved.isOpen ? 'check-circle' : 'alert-circle'}>{saved.isOpen ? 'Menerima pesanan' : 'Tidak menerima pesanan'}</Badge>
        </section>}
        {notice && (
          <Notice tone={notice.success ? 'success' : 'error'}>{notice.text}</Notice>
        )}
        {loading ? (
          <StateBlock variant="loading" title="Memuat pengaturan…" />
        ) : !bearer && status !== 'error' ? (
          <OwnerState icon="user" title="Masuk sebagai pemilik restoran" text="Masuk untuk membuat dan mengubah profil restoran."
            action={<Link className="rp-pill" href="/login/">Masuk<Icon name="arrow-right" size={16} /></Link>} />
        ) : loadError ? (
          <OwnerState tone="error" title="Pengaturan belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi."
            action={<button type="button" className="rp-pill" onClick={() => void refresh()}><Icon name="refresh" size={16} />Muat ulang</button>} />
        ) : (
          <form className="rs-form" onSubmit={save} onInvalid={showInvalid} aria-busy={!!busy}>
            <fieldset disabled={!!busy}>
              <SettingsProfile restaurant={restaurant} errors={errors} change={change} upload={upload} />
              <SettingsDetails restaurant={restaurant} errors={errors} change={change} />
            </fieldset>
            <div className="rs-actions" data-dirty={dirty}>
            <span className="op-meta">{dirty ? 'Ada perubahan yang belum disimpan' : notice?.success ? 'Perubahan tersimpan' : 'Belum ada perubahan'}</span>
            <button className="rp-btn rp-btn--primary rs-save" type="submit" disabled={!!busy}>
              {busy === 'save' ? 'Menyimpan...' : busy === 'upload' ? 'Mengunggah...' : creating ? 'Buat profil restoran' : 'Simpan perubahan'}
            </button>
            {dirty && !busy && <button className="rs-text-button" type="button" onClick={() => {
              setRestaurant(saved)
              setErrors({})
              setNotice(null)
            }}>Batal</button>}
            </div>
          </form>
        )}
      </div>
    </MenuShell>
  )
}
