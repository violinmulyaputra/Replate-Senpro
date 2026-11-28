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
        <header className="listing-heading"><h1>Listing Surplus</h1><p>Kelola surplus yang ditawarkan dari catatan produksi.</p></header>
        {restaurantStatus === 'loading' || loading && restaurantStatus !== 'error' ? <div className="listing-state" role="status">Memuat listing…</div> : loadError || restaurantStatus === 'error' ? <><p className="listing-alert" role="alert">⚠ {error}</p><button className="listing-primary" onClick={() => restaurantStatus === 'error' ? void refreshRestaurant() : token && void load(token)}>Coba Lagi</button></> : !restaurant ? <OwnerNoRestaurant text="Buat profil restoran sebelum mempublikasikan surplus." /> : <>
          <section className="listing-stats" aria-label="Ringkasan listing">
            <article><small>Listing aktif</small><strong>{active.length}</strong><span>tayang di marketplace</span></article>
            <article><small>Porsi tersedia</small><strong>{active.reduce((sum, item) => sum + item.availableQuantity, 0)}</strong><span>dari listing Aktif</span></article>
            <article><small>Rata-rata harga / listing</small><strong>{listings.length ? currency(listings.reduce((sum, item) => sum + item.rescuePrice, 0) / listings.length) : '—'}</strong><span>dari semua {listings.length} listing</span></article>
          </section>
          <section className="listing-filter-card"><h2>Cari &amp; filter listing</h2><label>Nama menu<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari nama menu..." /></label><p>Status listing</p><div className="listing-filters" role="group" aria-label="Filter status listing">{statuses.map(item => <button key={item} aria-pressed={status === item} className={status === item ? 'selected' : ''} onClick={() => setStatus(item)} type="button">{status === item ? '◉' : '○'}　{item === 'Semua' ? 'Semua Listing' : statusText[item]}</button>)}</div><Link className="listing-primary" href="/owner/listings/new/">Buat Listing Baru</Link></section>
          {error && <p className="listing-alert" role="alert">⚠ {error}</p>}
          {visible.length === 0 ? <div className="listing-state"><h2>{query || status !== 'Semua' ? 'Tidak ada listing yang cocok' : 'Belum ada listing surplus'}</h2><p>{query || status !== 'Semua' ? 'Coba kata pencarian atau filter lain.' : 'Buat listing dari catatan produksi agar pelanggan dapat memesan.'}</p>{listings.length === 0 ? <Link className="listing-primary" href="/owner/listings/new/">Buat Listing Pertama</Link> : <button className="listing-primary" onClick={() => { setQuery(''); setStatus('Semua') }}>Reset filter</button>}</div> : visible.map(item => {
            const photo = menus.find(menu => menu.menuId === item.menuId)?.photos[0]
            return <article className="listing-item" key={item.surplusListingId}><div className="listing-item-head"><Image src={photo ? mediaUrl(photo) : '/menu/veggie.jpg'} alt={item.menuName} width={64} height={64} unoptimized /><div><h2>{item.menuName}</h2><span className={`listing-status ${item.status.toLowerCase()}`}>{statusText[item.status]}</span></div></div><div className="listing-item-data"><div><small>Harga surplus</small><strong className="listing-price">{currency(item.rescuePrice)}</strong></div><div><small>Porsi tersedia / awal</small><strong>{item.availableQuantity} dari {item.initialQuantity} porsi</strong></div><div><small>Jadwal pickup</small><strong>{shortDate(item.pickupStart)}</strong><span>{time(item.pickupStart)}–{time(item.pickupEnd)} WIB</span></div></div><div className="listing-actions"><Link href={`/owner/listings/new/?edit=${item.surplusListingId}`}>Ubah</Link><button disabled={item.status === 'Closed'} onClick={() => setConfirm(item)}>Tutup</button></div></article>
          })}
          <p className="listing-footnote">Menutup listing tidak menghapus histori pesanan.</p>
        </>}
      </div>
      {confirm && <dialog ref={dialog} className="listing-dialog" aria-labelledby="confirm-title" onCancel={event => { event.preventDefault(); if (!closing) setConfirm(null) }} onClose={() => setConfirm(null)}><h2 id="confirm-title">Tutup listing ini? Listing tidak lagi tampil di marketplace.</h2><p>{confirm.menuName} • {shortDate(confirm.pickupStart)} • {time(confirm.pickupStart)}–{time(confirm.pickupEnd)} WIB</p><p>Histori pesanan tetap tersimpan. Pesanan yang sudah dibuat tidak dihapus.</p><div className="listing-actions"><button disabled={!!closing} onClick={() => setConfirm(null)}>Batal</button><button disabled={!!closing} onClick={() => void closeListing(confirm.surplusListingId)}>{closing ? 'Menutup…' : 'Tutup Listing'}</button></div></dialog>}
    </MenuShell>
  )
}
