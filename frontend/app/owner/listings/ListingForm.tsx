'use client'

import Select from '../../ui/Select'

import { orderCurrency as rupiah } from '../../../lib/order-api'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  mediaUrl,
  ownerRequest,
  ownerToken,
  type Menu,
  type Production,
} from '../../../lib/menu-api'
import type { SurplusListing, SurplusListingInput } from '../../../lib/listing-api'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const currency = rupiah
const productionDateLabel = (value: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
function localDate(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
function dateForInput(value: string) {
  const date = new Date(value)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
function timeForInput(value: string) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).format(new Date(value))
}
function isoLocal(date: string, time: string) {
  return new Date(`${date}T${time}:00`).toISOString()
}

type ListingFormValues = {
  rescuePrice: number
  initialQuantity: number
  pickupStart: string
  pickupEnd: string
  pickupInstructions: string | null
  status: 'Active' | 'Draft'
}

export default function ListingForm() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const { restaurant, status: restaurantStatus, refresh: refreshRestaurant } = useOwnerRestaurant()
  const [menus, setMenus] = useState<Menu[]>([])
  const [productions, setProductions] = useState<Production[]>([])
  const [listings, setListings] = useState<SurplusListing[]>([])
  const [editId, setEditId] = useState<number | null>(null)
  const [productionId, setProductionId] = useState<number | null>(null)
  const [rescuePrice, setRescuePrice] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [pickupDate, setPickupDate] = useState(localDate(new Date().getHours() >= 17 ? 1 : 0))
  const [pickupStart, setPickupStart] = useState('17:00')
  const [pickupEnd, setPickupEnd] = useState('19:00')
  const [instructions, setInstructions] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<'price' | 'quantity' | 'pickup' | null>(null)

  useEffect(() => {
    if (restaurantStatus !== 'ready') return
    let cancelled = false
    void (async () => {
      const value = ownerToken()
      if (!value) {
        router.replace('/login/')
        setLoading(false)
        return
      }
      setToken(value)
      const edit = Number(new URLSearchParams(window.location.search).get('edit'))
      const validEdit = Number.isSafeInteger(edit) && edit > 0 ? edit : null
      setEditId(validEdit)
      try {
        const first = restaurant
        if (!first) return
        const current = validEdit
          ? await ownerRequest<SurplusListing>(`/api/owner/listings/${validEdit}`, value)
          : null
        const day = current?.productionDate ?? localDate()
        const [menuData, productionData, listingData] = await Promise.all([
          ownerRequest<Menu[]>(`/api/owner/restaurants/${first.restaurantId}/menus`, value),
          ownerRequest<Production[]>(`/api/owner/restaurants/${first.restaurantId}/production?date=${day}`, value),
          ownerRequest<SurplusListing[]>(`/api/owner/restaurants/${first.restaurantId}/listings`, value),
        ])
        if (cancelled) return
        setMenus(menuData.filter((menu) => menu.isActive))
        setProductions(productionData)
        setListings(listingData)
        if (current) {
          setProductionId(current.productionRecordId)
          setRescuePrice(String(current.rescuePrice))
          setQuantity(current.initialQuantity)
          setPickupDate(dateForInput(current.pickupStart))
          setPickupStart(timeForInput(current.pickupStart))
          setPickupEnd(timeForInput(current.pickupEnd))
          setInstructions(current.pickupInstructions ?? '')
        } else {
          const firstRecord = productionData.find((record) => record.surplusQuantity > 0)
          if (firstRecord) {
            setProductionId(firstRecord.productionRecordId)
            setQuantity(firstRecord.surplusQuantity)
            const menu = menuData.find((item) => item.menuId === firstRecord.menuId)
            if (menu) setRescuePrice(String(Math.round(menu.normalPrice * 0.43)))
          }
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Data listing belum dapat dimuat.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [router, restaurantStatus, restaurant])

  const production = productions.find((record) => record.productionRecordId === productionId) ?? null
  const menu = menus.find((item) => item.menuId === production?.menuId) ?? null
  const currentListing = listings.find((item) => item.surplusListingId === editId)
  const sold = currentListing ? currentListing.initialQuantity - currentListing.availableQuantity : 0
  const reservedElsewhere = production ? listings.filter((item) => item.productionRecordId === production.productionRecordId && item.surplusListingId !== editId).reduce((sum, item) => sum + (item.status === 'Active' ? item.initialQuantity : item.initialQuantity - item.availableQuantity), 0) : 0
  const maxQuantity = production ? Math.max(0, production.surplusQuantity - reservedElsewhere) : 0
  const discount = menu && menu.normalPrice > 0 && Number(rescuePrice) > 0 ? Math.max(0, Math.round((1 - Number(rescuePrice) / menu.normalPrice) * 100)) : 0
  const image = menu?.photos[0] ? mediaUrl(menu.photos[0]) : '/menu/veggie.jpg'
  const availableMenus = useMemo(() => menus.filter((item) => productions.some((record) => record.menuId === item.menuId && (record.surplusQuantity > 0 || record.productionRecordId === productionId))), [menus, productions, productionId])

  function selectProduction(value: string) {
    const next = Number(value)
    setProductionId(Number.isSafeInteger(next) ? next : null)
    const record = productions.find((item) => item.productionRecordId === next)
    const selectedMenu = menus.find((item) => item.menuId === record?.menuId)
    if (selectedMenu) {
      setRescuePrice(String(Math.round(selectedMenu.normalPrice * 0.43)))
      setQuantity(Math.max(1, record?.surplusQuantity ?? 1))
    }
  }

  async function save(status: 'Draft' | 'Active', form: HTMLFormElement, now = new Date()) {
    if (!token || !restaurant || !production) {
      setError('Pilih menu yang memiliki catatan produksi dan surplus hari ini.')
      return
    }
    setInvalid(null)
    const price = Number(rescuePrice)
    if (!Number.isFinite(price) || price <= 0 || price >= (menu?.normalPrice ?? 0)) {
      setInvalid('price'); document.getElementById('listing-price')?.focus()
      setError('Harga surplus harus lebih kecil dari harga normal menu.')
      return
    }
    if (new Date(`${pickupDate}T${pickupStart}:00`).getTime() <= now.getTime() || new Date(`${pickupDate}T${pickupEnd}:00`).getTime() <= new Date(`${pickupDate}T${pickupStart}:00`).getTime()) {
      setInvalid('pickup'); document.getElementById('listing-date')?.focus()
      setError('Jendela pickup harus dimulai di masa depan dan berakhir setelah waktu mulai.')
      return
    }
    if (quantity < sold || quantity > maxQuantity) {
      setInvalid('quantity'); document.getElementById('listing-quantity')?.focus()
      setError(quantity > maxQuantity
        ? `Jumlah melebihi surplus yang tersedia. Maksimal ${maxQuantity} porsi dari catatan produksi ini.`
        : `Jumlah tidak boleh kurang dari ${Math.max(1, sold)} porsi${sold > 0 ? ' karena sudah dipesan' : ''}.`)
      return
    }
    if (!form.reportValidity()) return
    const payload: SurplusListingInput = {
      productionRecordId: production.productionRecordId,
      rescuePrice: price,
      initialQuantity: quantity,
      pickupStart: isoLocal(pickupDate, pickupStart),
      pickupEnd: isoLocal(pickupDate, pickupEnd),
      pickupInstructions: instructions.trim(),
      status,
    }
    setSaving(true)
    setError('')
    try {
      await ownerRequest<ListingFormValues>(editId ? `/api/owner/listings/${editId}` : `/api/owner/restaurants/${restaurant.restaurantId}/listings`, token, {
        method: editId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      router.push('/owner/listings/')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Listing belum dapat disimpan.')
    } finally {
      setSaving(false)
    }
  }

  function submit(status: 'Active' | 'Draft') {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const form = event.currentTarget
      void save(status, form)
    }
  }

  return (
    <MenuShell restaurant={restaurant?.name ?? ''} active="listing">
      <main className="listing-page listing-editor">
        <header className="listing-heading"><h1>{editId ? 'Ubah listing surplus' : 'Buat listing surplus'}</h1><p>Terbitkan makanan dari surplus produksi yang tercatat</p></header>
        {restaurantStatus === "error" ? <><p role="alert">Restoran belum dapat dimuat.</p><button onClick={() => void refreshRestaurant()}>Coba lagi</button></> : restaurantStatus === "loading" || loading ? <div className="listing-state" role="status">Memuat menu dan catatan produksi…</div> : !restaurant && !error ? <OwnerNoRestaurant text="Buat profil restoran sebelum membuat listing." /> : !restaurant ? <p className="listing-alert" role="alert">⚠ {error}</p> : !editId && !availableMenus.length && !error ? <div className="listing-state"><h2>Belum ada menu dengan surplus</h2><p>Tambahkan menu atau catat produksi dengan surplus terlebih dahulu.</p><Link className="rp-btn rp-btn--primary" href="/owner/menu/">Tambah menu atau catatan produksi</Link></div> : <form id="surplus-listing-form" onSubmit={submit('Active')} noValidate>
          {error && <p className="listing-alert" role="alert">⚠ {error}</p>}
          <section className="listing-card op-card"><h2>Menu &amp; sumber surplus</h2><Select id="listing-production" label="Pilih menu" value={String(productionId ?? '')} onChange={selectProduction} required disabled={!!editId} options={[{ value: '', label: 'Pilih menu dengan catatan produksi' }, ...availableMenus.flatMap(item => productions.filter(record => record.menuId === item.menuId && (record.surplusQuantity > 0 || record.productionRecordId === productionId)).map(record => ({ value: String(record.productionRecordId), label: `${item.name} · ${record.surplusQuantity} porsi tersedia` })))]} /><small>Pilih menu dengan catatan produksi dan surplus.</small>{production ? <><p>Catatan {productionDateLabel(production.productionDate)}: {production.producedQuantity} diproduksi, {production.soldQuantity} terjual reguler, {production.surplusQuantity} surplus.</p><strong>{maxQuantity} porsi tersedia dari catatan produksi</strong></> : <p>Belum ada menu dengan catatan produksi dan jumlah surplus. <Link href="/owner/menu/">Catat produksi →</Link></p>}</section>
          <section className="listing-card op-card"><h2>Harga surplus</h2><small>Harga normal menu</small><p className="listing-price">{menu ? currency(menu.normalPrice) : 'Belum ada menu dipilih'}</p><label htmlFor="listing-price">Harga surplus (Rp)</label><input className="rp-input" id="listing-price" type="number" min="1" max={Math.max(1, (menu?.normalPrice ?? 1) - 1)} step="1" value={rescuePrice} onChange={event => setRescuePrice(event.target.value)} required aria-invalid={invalid === 'price'} aria-describedby="price-help" /><small id="price-help">{invalid === 'price' ? `⚠ ${error}` : 'Harus lebih kecil dari harga normal menu.'}</small><p>{discount ? `Diskon ${discount}%` : 'Persentase diskon dihitung setelah harga diisi.'}</p></section>
          <section className="listing-card op-card"><h2>Jumlah porsi</h2><p>Tidak boleh melebihi surplus tercatat.</p><div className="listing-stepper"><button type="button" aria-label="Kurangi porsi" disabled={quantity <= Math.max(1, sold)} onClick={() => setQuantity(value => Math.max(Math.max(1, sold), value - 1))}>−</button><input id="listing-quantity" aria-label="Jumlah porsi surplus" aria-invalid={invalid === 'quantity'} aria-describedby="quantity-help" type="number" min={Math.max(1, sold)} max={maxQuantity} value={quantity} onChange={event => setQuantity(Number(event.target.value))} required /><button type="button" aria-label="Tambah porsi" disabled={quantity >= maxQuantity} onClick={() => setQuantity(value => Math.min(maxQuantity, value + 1))}>＋</button></div><small id="quantity-help">{invalid === 'quantity' && `⚠ ${error}`}</small></section>
          <section className="listing-card op-card"><h2>Jadwal pengambilan</h2><label htmlFor="listing-date">Tanggal pickup</label><input className="rp-input" id="listing-date" type="date" min={localDate()} value={pickupDate} onChange={event => setPickupDate(event.target.value)} required disabled={sold > 0} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" /><div className="listing-time-grid"><label>Waktu mulai<input className="rp-input" type="time" value={pickupStart} onChange={event => setPickupStart(event.target.value)} required disabled={sold > 0} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" /></label><label>Waktu selesai<input className="rp-input" type="time" value={pickupEnd} onChange={event => setPickupEnd(event.target.value)} required disabled={sold > 0} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" /></label></div><small id="pickup-help">{invalid === 'pickup' ? `⚠ ${error}` : 'Gunakan WIB. Mulai harus di masa depan; selesai harus setelah mulai.'}</small>{sold > 0 && <small>Jadwal dikunci karena {sold} porsi sudah dipesan.</small>}</section>
          <section className="listing-card op-card"><h2>Catatan &amp; instruksi pickup</h2><label htmlFor="listing-instructions">Instruksi pickup (opsional)</label><textarea className="rp-input" id="listing-instructions" maxLength={250} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Tulis instruksi pickup (opsional)..." /><small>{instructions.length}/250 karakter</small><p>Ditampilkan pada detail pesanan customer.</p></section>
          <section className="listing-card op-card listing-preview"><h2>Pratinjau marketplace</h2><div className="listing-preview-photo"><Image src={image} alt={menu?.name ?? 'Pratinjau menu'} fill sizes="(max-width: 760px) 100vw, 1100px" unoptimized /></div>{menu ? <><h3>{menu.name}</h3><p>{currency(Number(rescuePrice) || 0)} · {quantity} porsi · {pickupStart}–{pickupEnd} WIB</p></> : <p>Pilih menu, isi harga, jumlah, dan jadwal untuk melihat pratinjau.</p>}</section>
          <p className="listing-info">◷　Listing otomatis ditutup saat stok habis atau waktu pickup berakhir.</p><div className="listing-form-actions"><button className="rp-btn rp-btn--secondary" type="button" disabled={saving} onClick={event => { const form = event.currentTarget.form; if (form) void save('Draft', form) }}>Simpan draft</button><button className="rp-btn rp-btn--primary" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editId ? 'Simpan perubahan' : 'Publikasikan listing'}</button></div>
        </form>}
      </main>
    </MenuShell>
  )
}
