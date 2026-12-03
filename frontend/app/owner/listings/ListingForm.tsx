'use client'
import { calendarDate } from '../../../lib/format'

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
import OwnerState from '../OwnerState'
import Icon from '../../ui/Icon'
import BackLink from '../../ui/BackLink'
import Badge from '../../ui/Badge'
import Notice from '../../ui/Notice'
import Stepper from '../../ui/Stepper'
import Field, { TextAreaField } from '../../ui/Field'
import StateBlock from '../../ui/StateBlock'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const currency = rupiah
const INSTRUCTIONS_MAX = 250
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

  const ready = restaurantStatus === 'ready' && !loading && Boolean(restaurant)
  const noSurplus = ready && !editId && !availableMenus.length && !error
  const priceValue = Number(rescuePrice) || 0
  const lockedSchedule = sold > 0

  return (
    <MenuShell restaurant={restaurant?.name ?? ''} location={restaurant?.address} active="listing">
      <div className="op-page mf-page">
        <header className="mf-header">
          <BackLink href="/owner/listings/" label="Listing surplus" />
          {restaurant && <h1 className="op-title">{editId ? 'Ubah listing surplus' : 'Buat listing surplus'}</h1>}
          {ready && !noSurplus && <p>Atur harga, jumlah porsi, dan jadwal ambil sebelum menayangkan surplus.</p>}
        </header>
        {restaurantStatus === 'error' ? <OwnerState tone="error" title="Restoran belum dapat dimuat" text="Periksa koneksi internet, lalu coba lagi."
          action={<button type="button" className="rp-pill" onClick={() => void refreshRestaurant()}><Icon name="refresh" size={16} />Muat ulang</button>} />
          : restaurantStatus === 'loading' || loading ? <StateBlock variant="loading" title="Memuat menu dan catatan produksi…" />
          : !restaurant && !error ? <OwnerNoRestaurant text="Buat profil restoran sebelum membuat listing." />
          : !restaurant ? <OwnerState tone="error" title="Data listing belum dapat dimuat" text={error} />
          : noSurplus ? <OwnerState icon="box" title="Belum ada menu dengan surplus" text="Catat produksi yang punya sisa porsi terlebih dahulu, lalu buat listing dari sana."
            action={<Link className="rp-pill" href="/owner/menu/">Catat produksi<Icon name="arrow-right" size={16} /></Link>} />
          : <form id="surplus-listing-form" className="mf-layout" onSubmit={submit('Active')} noValidate aria-busy={saving}>
            <div className="mf-main">
              {error && <Notice tone="error">{error}</Notice>}

              <section className="rp-panel mf-card" aria-labelledby="lf-source">
                <h2 id="lf-source">Menu &amp; sumber surplus</h2>
                <Select id="listing-production" label="Pilih menu" value={String(productionId ?? '')} onChange={selectProduction} required disabled={!!editId}
                  options={[{ value: '', label: 'Pilih menu dengan catatan produksi' }, ...availableMenus.flatMap(item => productions
                    .filter(record => record.menuId === item.menuId && (record.surplusQuantity > 0 || record.productionRecordId === productionId))
                    .map(record => ({ value: String(record.productionRecordId), label: item.name })))]} />
                {production ? <div className="lf-record">
                  <span className="lf-record__title"><Icon name="calendar" size={16} />Catatan {calendarDate(production.productionDate)}</span>
                  <dl>
                    <div><dt>Diproduksi</dt><dd>{production.producedQuantity} porsi</dd></div>
                    <div><dt>Terjual</dt><dd>{production.soldQuantity} porsi</dd></div>
                    <div><dt>Surplus</dt><dd>{production.surplusQuantity} porsi</dd></div>
                  </dl>
                </div> : <p className="mf-lead">Pilih menu yang memiliki catatan produksi dan sisa porsi. <Link href="/owner/menu/">Catat produksi</Link></p>}
              </section>

              <section className="rp-panel mf-card" aria-labelledby="lf-price">
                <h2 id="lf-price">Harga &amp; jumlah porsi</h2>
                <div className="lf-normal">
                  <span>Harga normal: {menu ? currency(menu.normalPrice) : '—'}</span>
                  {discount > 0 && <Badge tone="discount">Diskon {discount}%</Badge>}
                </div>
                <Field id="listing-price" label="Harga surplus" prefix="Rp" type="number" inputMode="numeric" min="1" max={Math.max(1, (menu?.normalPrice ?? 1) - 1)} step="1"
                  value={rescuePrice} onChange={event => setRescuePrice(event.target.value)} required aria-invalid={invalid === 'price'}
                  hint={invalid === 'price' ? undefined : 'Harga surplus harus lebih rendah dari harga normal.'} error={invalid === 'price' ? error : undefined} />
                <div className="lf-qty">
                  <div><strong id="listing-quantity-label">Jumlah porsi</strong><small>Maksimal {maxQuantity} porsi{sold > 0 ? ` · ${sold} sudah dipesan` : ''}</small></div>
                  <Stepper value={quantity} min={Math.max(1, sold)} max={maxQuantity} labelledBy="listing-quantity-label"
                    onDecrease={() => setQuantity(value => Math.max(Math.max(1, sold), value - 1))} onIncrease={() => setQuantity(value => Math.min(maxQuantity, value + 1))}
                    input={{ id: 'listing-quantity', onChange: setQuantity, invalid: invalid === 'quantity', describedBy: 'quantity-help' }} />
                </div>
                {invalid === 'quantity' && <small id="quantity-help" className="rp-field__error">{error}</small>}
              </section>

              <section className="rp-panel mf-card" aria-labelledby="lf-schedule">
                <h2 id="lf-schedule">Jadwal pengambilan</h2>
                <Field id="listing-date" label="Tanggal pengambilan" type="date" min={localDate()} value={pickupDate} onChange={event => setPickupDate(event.target.value)}
                  required disabled={lockedSchedule} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" />
                <div className="lf-times">
                  <Field id="listing-start" label="Waktu mulai" type="time" value={pickupStart} onChange={event => setPickupStart(event.target.value)}
                    required disabled={lockedSchedule} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" />
                  <Field id="listing-end" label="Waktu selesai" type="time" value={pickupEnd} onChange={event => setPickupEnd(event.target.value)}
                    required disabled={lockedSchedule} aria-invalid={invalid === 'pickup'} aria-describedby="pickup-help" />
                </div>
                <small id="pickup-help" className={invalid === 'pickup' ? 'rp-field__error' : 'rp-field__hint'}>{invalid === 'pickup' ? error : 'Gunakan WIB. Waktu mulai harus di masa depan dan waktu selesai harus setelahnya.'}</small>
                {lockedSchedule && <small className="rp-field__hint lf-lock"><Icon name="lock" size={14} /> Jadwal dikunci karena {sold} porsi sudah dipesan.</small>}
              </section>

              <section className="rp-panel mf-card" aria-labelledby="lf-instructions">
                <h2 id="lf-instructions">Instruksi pengambilan</h2>
                <TextAreaField id="listing-instructions" label="Instruksi (opsional)" rows={3} maxLength={INSTRUCTIONS_MAX} count value={instructions}
                  onChange={event => setInstructions(event.target.value)} placeholder="Contoh: Ambil di kasir depan" />
                <p className="mf-lead">Pembeli akan melihat instruksi ini di detail pesanan.</p>
              </section>
            </div>

            <div className="lf-side">
              <aside className="rp-panel mf-card mf-preview" aria-labelledby="lf-preview">
                <h2 id="lf-preview">Pratinjau marketplace</h2>
                <div className="mf-preview__card">
                  <div className="mf-preview__photo">{menu?.photos[0] ? <Image src={mediaUrl(menu.photos[0])} alt="" fill sizes="304px" unoptimized /> : <Icon name="utensils" size={28} />}</div>
                  <div className="mf-preview__body">
                    <small>{restaurant.name}</small>
                    <strong>{menu?.name ?? 'Pilih menu'}</strong>
                    <span className="lf-preview__price"><b>{currency(priceValue)}</b>{menu && <del>{currency(menu.normalPrice)}</del>}</span>
                    <span className="lf-preview__time"><Icon name="clock" size={14} />{pickupStart.replace(':', '.')}–{pickupEnd.replace(':', '.')} WIB</span>
                    <span>Tersedia {quantity} porsi</span>
                  </div>
                </div>
              </aside>
              <Notice role={null}>Listing otomatis ditutup saat stok habis atau waktu pengambilan berakhir.</Notice>
              <div className="mf-actions lf-actions">
                <button className="mf-soft" type="button" disabled={saving} onClick={event => { const form = event.currentTarget.form; if (form) void save('Draft', form) }}>Simpan draft</button>
                <button className="mf-primary" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editId ? 'Simpan perubahan' : 'Publikasikan listing'}</button>
              </div>
            </div>
          </form>}
      </div>
    </MenuShell>
  )
}
