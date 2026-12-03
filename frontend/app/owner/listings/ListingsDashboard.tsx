'use client'
import { pickupWindowLabel } from '../../../lib/format'
import { isListingLive, listingDisplayStatus } from '../../../lib/listing-status'

import { orderCurrency as rupiah } from '../../../lib/order-api'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { mediaUrl, ownerRequest, ownerToken, type Menu } from '../../../lib/menu-api'
import type { ListingStatus, SurplusListing } from '../../../lib/listing-api'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import OwnerPageHeader from '../OwnerPageHeader'
import OwnerStats from '../OwnerStats'
import Icon from '../../ui/Icon'
import { ListingStatusBadge } from '../../ui/StatusBadge'
import Notice from '../../ui/Notice'
import StateBlock from '../../ui/StateBlock'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'
import OwnerState from '../OwnerState'


const statuses: Array<'Semua' | ListingStatus> = ['Semua', 'Active', 'Draft', 'Closed']
const statusText: Record<ListingStatus, string> = { Active: 'Aktif', Draft: 'Draft', Closed: 'Ditutup' }
const currency = rupiah

export default function ListingsDashboard() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const { restaurant, status: restaurantStatus, refresh: refreshRestaurant } = useOwnerRestaurant()
  const [listings, setListings] = useState<SurplusListing[]>([])
  const [status, setStatus] = useState<(typeof statuses)[number]>('Semua')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [closing, setClosing] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [menus, setMenus] = useState<Menu[]>([])
  const [confirm, setConfirm] = useState<SurplusListing | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (confirm) dialog.current?.showModal() }, [confirm])

  const load = useCallback(async (value: string) => {
    setError('')
    setLoadError(false)
    setLoading(true)
    try {
      const first = restaurant
      if (first) {
        const [items, menuItems] = await Promise.all([ownerRequest<SurplusListing[]>(`/api/owner/restaurants/${first.restaurantId}/listings`, value), ownerRequest<Menu[]>(`/api/owner/restaurants/${first.restaurantId}/menus`, value)])
        setListings(items); setMenus(menuItems)
      }
      else setListings([])
    } catch (cause) {
      setLoadError(true)
      setError(cause instanceof Error ? cause.message : 'Listing belum dapat dimuat.')
    } finally {
      setLoading(false)
    }
  }, [restaurant])

  useEffect(() => {
    if (restaurantStatus !== 'ready') return
    void (async () => {
      const value = ownerToken()
      if (!value) {
        router.replace('/login/')
        setLoading(false)
        return
      }
      setToken(value)
      await load(value)
    })()
  }, [router, restaurantStatus, load])

  const visible = useMemo(() => listings.filter((listing) =>
    (status === 'Semua' || (status === 'Active' ? isListingLive(listing) : listing.status === status)) &&
    `${listing.menuName} ${listing.status}`.toLowerCase().includes(query.toLowerCase()),
  ), [listings, query, status])
  const active = listings.filter((listing) => isListingLive(listing))
  const ready = restaurantStatus === 'ready' && !loading && !loadError && Boolean(restaurant)

  async function closeListing(listingId: number) {
    if (!token) return
    setClosing(listingId)
    setError('')
    try {
      await ownerRequest(`/api/owner/listings/${listingId}`, token, { method: 'DELETE' })
      setConfirm(null)
      await load(token)
    } catch (cause) {
      setConfirm(null)
      setError(cause instanceof Error ? cause.message : 'Listing belum dapat ditutup.')
    } finally {
      setClosing(null)
    }
  }

  return (
    <MenuShell restaurant={restaurant?.name ?? ''} active="listing">
      <div className="listing-page">
        <OwnerPageHeader title="Listing surplus" action={ready ? <Link className="rp-btn rp-btn--primary" href="/owner/listings/new/"><Icon name="plus" size={18} /> Buat listing</Link> : undefined} />
        {ready && <OwnerStats size="md" stats={[
          { label: 'Listing aktif', value: active.length },
          { label: 'Porsi tersedia', value: active.reduce((sum, item) => sum + item.availableQuantity, 0), unit: 'porsi' },
          { label: 'Rata-rata harga', value: listings.length ? currency(listings.reduce((sum, item) => sum + item.rescuePrice, 0) / listings.length) : '—' },
        ]} />}
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <StateBlock variant="loading" title="Memuat listing…" /> : loadError || restaurantStatus === 'error' ? <OwnerState tone="error" title="Listing belum dapat dimuat" text={error || 'Periksa koneksi internet, lalu coba lagi.'} action={<button type="button" className="rp-pill" onClick={() => restaurantStatus === 'error' ? void refreshRestaurant() : token && void load(token)}><Icon name="refresh" size={16} />Muat ulang</button>} /> : !restaurant ? <OwnerNoRestaurant text="Buat profil restoran sebelum mempublikasikan surplus." /> : <>
          <div className="listing-panel-heading"><h2>Daftar listing</h2><p>{visible.length} listing</p></div>
          <section className="listing-toolbar" aria-label="Cari dan filter listing">
            <label className="listing-search-label"><span className="sr-only">Cari nama menu</span><input className="rp-input" value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama menu" /></label>
            <div className="listing-filters" role="group" aria-label="Filter status listing">{statuses.map(item => <button key={item} aria-pressed={status === item} className="op-chip" onClick={() => setStatus(item)} type="button">{item === 'Semua' ? 'Semua' : statusText[item]}</button>)}</div>
          </section>
          {error && <Notice tone="error">{error}</Notice>}
          {visible.length === 0 ? (listings.length === 0
            ? <OwnerState icon="box" title="Belum ada listing surplus" text="Buat listing dari catatan produksi agar pelanggan dapat memesan."
              action={<Link className="rp-pill" href="/owner/listings/new/"><Icon name="plus" size={16} />Buat listing pertama</Link>} />
            : <OwnerState compact icon="search" title="Tidak ada listing yang cocok" text="Coba kata pencarian atau filter lain."
              action={<button type="button" className="rp-pill" onClick={() => { setQuery(''); setStatus('Semua') }}><Icon name="refresh" size={16} />Reset filter</button>} />) : <div className="listing-table-card"><div className="listing-table-head"><span>Menu</span><span>Pengambilan</span><span>Harga</span><span>Stok</span><span>Status</span><span>Tindakan</span></div><ul className="listing-list">{visible.map(item => {
            const menu = menus.find(menu => menu.menuId === item.menuId)
            const photo = menu?.photos[0]
            const pickup = pickupWindowLabel(item.pickupStart, item.pickupEnd)
            return <li className="listing-table-row" data-status={item.status} key={item.surplusListingId}>
              <div className="listing-table-menu"><div className="listing-table-photo">{photo ? <Image src={mediaUrl(photo)} alt={item.menuName} fill sizes="48px" unoptimized /> : <span className="rp-photo-placeholder" role="img" aria-label="Belum ada foto"><Icon name="utensils" size={20} /></span>}</div><div><strong>{item.menuName}</strong><small>{menu?.category}</small></div></div>
              <div><strong>{pickup.date}</strong><small>{pickup.time}</small></div>
              <div className="listing-table-price"><strong>{currency(item.rescuePrice)}</strong>{menu && <small><del>{currency(menu.normalPrice)}</del></small>}</div>
              <div>{item.availableQuantity} dari {item.initialQuantity} porsi</div>
              <div><ListingStatusBadge status={listingDisplayStatus(item)} /></div>
              <div className="listing-table-actions"><Link className="rp-btn rp-btn--secondary" href={`/owner/listings/new/?edit=${item.surplusListingId}`}>Ubah</Link><button disabled={item.status === 'Closed'} onClick={() => setConfirm(item)}>{item.status === 'Closed' ? 'Ditutup' : 'Tutup listing'}</button></div>
            </li>
          })}</ul></div>}
          <p className="listing-footnote">Menutup listing tidak menghapus histori pesanan.</p>
        </>}
      </div>
      {confirm && <dialog ref={dialog} className="listing-dialog" aria-labelledby="confirm-title" onCancel={event => { event.preventDefault(); if (!closing) setConfirm(null) }} onClose={() => setConfirm(null)}><h2 id="confirm-title">Tutup listing ini? Listing tidak lagi tampil di marketplace.</h2><p>{confirm.menuName} • {pickupWindowLabel(confirm.pickupStart, confirm.pickupEnd).text}</p><p>Histori pesanan tetap tersimpan. Pesanan yang sudah dibuat tidak dihapus.</p><div className="listing-form-actions"><button className="rp-btn rp-btn--secondary" disabled={!!closing} onClick={() => setConfirm(null)}>Batal</button><button className="rp-btn rp-btn--primary" disabled={!!closing} onClick={() => void closeListing(confirm.surplusListingId)}>{closing ? 'Menutup…' : 'Tutup listing'}</button></div></dialog>}
    </MenuShell>
  )
}
