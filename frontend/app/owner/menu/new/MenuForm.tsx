'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { ownerRequest, ownerToken, type Menu, type MenuInput } from '../../../../lib/menu-api'
import OwnerNoRestaurant from '../../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../../OwnerRestaurantProvider'
import Icon from '../../../ui/Icon'
import BackLink from '../../../ui/BackLink'
import Notice from '../../../ui/Notice'
import OwnerState from '../../OwnerState'
import MenuShell from '../MenuShell'
import { MenuEmpty, MenuLoading } from '../MenuStates'
import MenuFields from './MenuFields'
import MenuPhotos from './MenuPhotos'
import MenuPreview from './MenuPreview'

const initial: MenuInput = {
  name: '', description: '', category: 'Salad & Healthy Bowl', normalPrice: 0,
  allergens: [], dietTags: [], allergenNote: null, isActive: true, photos: [],
}
const photoRequired = 'Pilih setidaknya satu foto menu.'
const formatError = 'Gunakan JPG, PNG, atau WebP maksimal 5 MB.'
const invalidSummary = 'Lengkapi informasi utama menu.'

export default function MenuForm() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const { restaurant, status: restaurantStatus, refresh: refreshRestaurant } = useOwnerRestaurant()
  const [menuId, setMenuId] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [missing, setMissing] = useState(false)
  const [form, setForm] = useState<MenuInput>(initial)
  const [price, setPrice] = useState('')
  const [gallery, setGallery] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [activity, setActivity] = useState<'' | 'upload' | 'save'>('')
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<Record<string, string>>({})

  useEffect(() => {
    if (restaurantStatus !== 'ready') return
    let current = true
    const value = ownerToken()
    const edit = Number(new URLSearchParams(window.location.search).get('edit'))
    const canEdit = Number.isSafeInteger(edit) && edit > 0
    async function load() {
      await Promise.resolve()
      if (!current) return
      setToken(value)
      setEditing(canEdit)
      setLoading(true)
      setLoadError('')
      try {
        if (!value) return
        const photos = await ownerRequest<string[]>('/api/owner/menu-media', value)
        if (!current) return
        const first = restaurant
        setGallery(photos)
        if (!first || !canEdit) return
        const menus = await ownerRequest<Menu[]>(`/api/owner/restaurants/${first.restaurantId}/menus`, value)
        if (!current) return
        const found = menus.find(menu => menu.menuId === edit)
        if (!found) {
          setMissing(true)
          return
        }
        setMenuId(found.menuId)
        setForm({
          name: found.name, description: found.description, category: found.category, normalPrice: found.normalPrice,
          allergens: found.allergens, dietTags: found.dietTags, allergenNote: found.allergenNote, isActive: found.isActive, photos: found.photos,
        })
        setPrice(String(found.normalPrice))
      } catch (cause) {
        if (current) setLoadError(cause instanceof Error ? cause.message : 'Gagal memuat data.')
      } finally {
        if (current) setLoading(false)
      }
    }
    void load()
    return () => { current = false }
  }, [refresh, restaurantStatus, restaurant])

  function change<K extends keyof MenuInput>(key: K, value: MenuInput[K]) {
    setForm(current => ({ ...current, [key]: value }))
    setInvalid(current => ({ ...current, [key]: '' }))
    setError('')
  }

  async function uploadPhoto(blob: Blob) {
    if (!token || activity) return
    setActivity('upload')
    setError('')
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) || blob.size > 5 * 1024 * 1024) {
        throw new Error(formatError)
      }
      const result = await ownerRequest<{ url: string }>('/api/owner/menu-media', token, {
        method: 'POST', headers: { 'Content-Type': blob.type }, body: blob,
      })
      setGallery(current => [result.url, ...current.filter(url => url !== result.url)])
      setForm(current => ({ ...current, photos: [result.url, ...current.photos.filter(url => url !== result.url)].slice(0, 8) }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengunggah foto.')
    } finally {
      setActivity('')
    }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) void uploadPhoto(file)
    event.target.value = ''
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !restaurant || activity) return
    const fields = Array.from(event.currentTarget.elements).filter(
      (field): field is HTMLInputElement | HTMLTextAreaElement =>
        (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && !field.validity.valid,
    )
    if (fields.length) {
      setInvalid(Object.fromEntries(fields.map(field => [field.name, field.validity.valueMissing ? 'Bagian ini wajib diisi.' : field.validationMessage])))
      setError(invalidSummary)
      fields[0].focus()
      return
    }
    if (form.photos.length === 0) {
      setError(photoRequired)
      document.getElementById('menu-photo-upload')?.focus()
      return
    }
    setActivity('save')
    setError('')
    try {
      await ownerRequest(menuId ? `/api/owner/menus/${menuId}` : `/api/owner/restaurants/${restaurant.restaurantId}/menus`, token, {
        method: menuId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      router.push('/owner/menu/')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan menu.')
    } finally {
      setActivity('')
    }
  }

  const noRestaurant = !loading && !loadError && token && !restaurant
  const ready = !loading && !loadError && restaurantStatus === 'ready' && Boolean(restaurant) && !missing
  const title = missing ? 'Menu tidak ditemukan' : editing ? 'Ubah menu' : 'Tambah menu'
  const actions = <>
    {activity === 'save' ? <button type="button" className="mf-soft" disabled>Batal</button>
      : <Link href="/owner/menu/" className="mf-soft">Batal</Link>}
    <button type="submit" className="mf-primary" disabled={Boolean(activity)}>{activity === 'save' ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan menu'}</button>
  </>
  return <MenuShell active="menu" restaurant={restaurant?.name ?? ''} location={restaurant?.address}>
    <div className="op-page mf-page">
      <header className="mf-header">
        <BackLink href="/owner/menu/" label="Menu & produksi" tone="soft" />
        {!noRestaurant && <h1 className="op-title">{title}</h1>}
        {ready && <p>Lengkapi detail menu sebelum mencatat produksi atau membuat listing surplus.</p>}
      </header>
      {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <MenuLoading>Memuat menu…</MenuLoading>
        : !token && restaurantStatus !== 'error' ? <MenuEmpty title="Masuk sebagai pemilik restoran" href="/login/" action="Masuk"/>
        : loadError || restaurantStatus === 'error' ? <OwnerState tone="error" title="Menu belum dapat dimuat" text={loadError || 'Periksa koneksi internet, lalu coba lagi.'}
          action={<button type="button" className="rp-pill" onClick={() => restaurantStatus === 'error' ? void refreshRestaurant() : setRefresh(count => count + 1)}><Icon name="refresh" size={16}/>Muat ulang</button>}/>
        : !restaurant ? <OwnerNoRestaurant/>
        : missing ? <MenuEmpty title="Menu tidak ditemukan" text="Menu mungkin telah dihapus atau tidak tersedia"
          href="/owner/menu/" action="Kembali ke daftar menu"/>
        : <form className="mf-layout" noValidate onSubmit={save} aria-busy={Boolean(activity)}>
          <div className="mf-main">
            {error && <Notice tone="error" id="menu-form-error">{error}</Notice>}
            <MenuPhotos photos={form.photos} gallery={gallery} busy={Boolean(activity)} uploading={activity === 'upload'}
              invalid={error === photoRequired || error === formatError} onChange={photos => change('photos', photos)}
              onUpload={upload}/>
            <MenuFields form={form} change={change} invalid={invalid} price={price} onPrice={value => {
              setPrice(value)
              change('normalPrice', Number(value))
            }}/>
          </div>
          <MenuPreview form={form} restaurant={restaurant.name} hasPrice={price !== ''} actions={actions}/>
        </form>}
    </div>
  </MenuShell>
}
