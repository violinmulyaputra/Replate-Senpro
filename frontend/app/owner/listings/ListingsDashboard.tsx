'use client'

import { orderCurrency as rupiah } from '../../../lib/order-api'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { mediaUrl, ownerRequest, ownerToken, type Menu } from '../../../lib/menu-api'
import type { ListingStatus, SurplusListing } from '../../../lib/listing-api'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const statuses: Array<'Semua' | ListingStatus> = ['Semua', 'Active', 'Draft', 'Closed']
const statusText: Record<ListingStatus, string> = { Active: 'Aktif', Draft: 'Draft', Closed: 'Ditutup' }
const currency = rupiah
const shortDate = (value: string) => new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
const time = (value: string) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(value))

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
    (status === 'Semua' || listing.status === status) &&
    `${listing.menuName} ${listing.status}`.toLowerCase().includes(query.toLowerCase()),
  ), [listings, query, status])
  const active = listings.filter((listing) => listing.status === 'Active')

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
        <header className="listing-heading"><h1>Listing surplus</h1><p>Kelola surplus yang ditawarkan dari catatan produksi</p></header>
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <div className="listing-state" role="status">Memuat listing…</div> : loadError || restaurantStatus === 'error' ? <><p className="listing-alert" role="alert">⚠ {error}</p><button className="rp-btn rp-btn--primary" onClick={() => restaurantStatus === 'error' ? void refreshRestaurant() : token && void load(token)}>Coba lagi</button></> : !restaurant ? <OwnerNoRestaurant text="Buat profil restoran sebelum mempublikasikan surplus." /> : <>
          <section className="listing-stats op-card op-card--tint" aria-label="Ringkasan listing">
            <article><small>Listing aktif</small><strong>{active.length}</strong><span>Tayang di marketplace</span></article>
            <article><small>Porsi tersedia</small><strong>{active.reduce((sum, item) => sum + item.availableQuantity, 0)}</strong><span>Listing aktif</span></article>
            <article><small>Rata-rata harga</small><strong>{listings.length ? currency(listings.reduce((sum, item) => sum + item.rescuePrice, 0) / listings.length) : '—'}</strong><span>Dari {listings.length} listing</span></article>
          </section>
          <section className="listing-toolbar" aria-label="Cari dan filter listing">
            <label className="listing-search-label"><span className="sr-only">Cari nama menu</span><input className="rp-input" value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama menu" /></label>
            <div className="listing-filters" role="group" aria-label="Filter status listing">{statuses.map(item => <button key={item} aria-pressed={status === item} className="op-chip" onClick={() => setStatus(item)} type="button">{item === 'Semua' ? 'Semua listing' : statusText[item]}</button>)}</div>
            <Link className="rp-btn rp-btn--primary" href="/owner/listings/new/">Buat listing</Link>
          </section>
          {error && <p className="listing-alert" role="alert">⚠ {error}</p>}
          {visible.length === 0 ? <div className="listing-state"><h2>{query || status !== 'Semua' ? 'Tidak ada listing yang cocok' : 'Belum ada listing surplus'}</h2><p>{query || status !== 'Semua' ? 'Coba kata pencarian atau filter lain.' : 'Buat listing dari catatan produksi agar pelanggan dapat memesan.'}</p>{listings.length === 0 ? <Link className="rp-btn rp-btn--primary" href="/owner/listings/new/">Buat listing pertama</Link> : <button className="rp-btn rp-btn--primary" onClick={() => { setQuery(''); setStatus('Semua') }}>Reset filter</button>}</div> : <ul className="op-card op-row-list listing-rows">{visible.map(item => {
            const menu = menus.find(menu => menu.menuId === item.menuId)
            const photo = menu?.photos[0]
            return <li className="op-row listing-row" key={item.surplusListingId}>
              <Image src={photo ? mediaUrl(photo) : '/menu/veggie.jpg'} alt={item.menuName} width={56} height={56} unoptimized />
              <div className="listing-row-content"><div className="listing-row-title"><h2>{item.menuName}</h2><span className={`rp-badge rp-badge--${item.status.toLowerCase()}`}>{statusText[item.status]}</span></div>
                <div className="listing-row-details"><span className="listing-row-price">{currency(item.rescuePrice)} {menu && <del>{currency(menu.normalPrice)}</del>}</span><span className="op-meta">{item.availableQuantity} dari {item.initialQuantity} porsi</span><span className="listing-pickup"><span className="op-meta">{shortDate(item.pickupStart)}</span><span className="listing-time">{time(item.pickupStart)}–{time(item.pickupEnd)} WIB</span></span></div>
              </div>
              <div className="listing-row-actions"><Link className="rp-btn rp-btn--ghost" href={`/owner/listings/new/?edit=${item.surplusListingId}`}>Ubah</Link><button className="rp-btn rp-btn--secondary" disabled={item.status === 'Closed'} onClick={() => setConfirm(item)}>Tutup</button></div>
            </li>
          })}</ul>}
          <p className="listing-footnote">Menutup listing tidak menghapus histori pesanan.</p>
        </>}
      </div>
      {confirm && <dialog ref={dialog} className="listing-dialog" aria-labelledby="confirm-title" onCancel={event => { event.preventDefault(); if (!closing) setConfirm(null) }} onClose={() => setConfirm(null)}><h2 id="confirm-title">Tutup listing ini? Listing tidak lagi tampil di marketplace.</h2><p>{confirm.menuName} • {shortDate(confirm.pickupStart)} • {time(confirm.pickupStart)}–{time(confirm.pickupEnd)} WIB</p><p>Histori pesanan tetap tersimpan. Pesanan yang sudah dibuat tidak dihapus.</p><div className="listing-form-actions"><button className="rp-btn rp-btn--secondary" disabled={!!closing} onClick={() => setConfirm(null)}>Batal</button><button className="rp-btn rp-btn--primary" disabled={!!closing} onClick={() => void closeListing(confirm.surplusListingId)}>{closing ? 'Menutup…' : 'Tutup listing'}</button></div></dialog>}
    </MenuShell>
  )
}
