'use client'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ownerRequest, ownerToken, type Menu, type Production } from '../../../lib/menu-api'
import Field from '../../ui/Field'
import Select from '../../ui/Select'
import Icon from '../../ui/Icon'
import StateBlock from '../../ui/StateBlock'
import MenuShell from '../menu/MenuShell'
import OwnerNoRestaurant from '../OwnerNoRestaurant'
import { useOwnerRestaurant } from '../OwnerRestaurantProvider'


const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' })
const number = (value: number) => value.toLocaleString('id-ID')
const rangeError = 'Tanggal awal tidak boleh melewati tanggal akhir.'
const menuUrl = '/owner/menu/'
const subscribeNoop = () => () => {}
const serverToken = () => null

export default function ProductionHistory() {
  const { restaurant, status, refresh } = useOwnerRestaurant()
  const restaurantError = status === 'error'
  // Read the session after hydration: the server snapshot is null, so the first client render matches the static HTML.
  const token = useSyncExternalStore(subscribeNoop, ownerToken, serverToken)
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const signedOut = hydrated && !token
  const profile = status === 'ready' ? { restaurants: restaurant ? [restaurant] : [] } : undefined
  const [menuId, setMenuId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [historyRetry, setHistoryRetry] = useState(0)
  const [result, setResult] = useState<{ key: string; menus: Menu[]; records: Production[]; error?: boolean }>()

  const restaurantId = restaurant?.restaurantId
  const invalid = Boolean(from && to && from > to)
  const params = new URLSearchParams()
  if (menuId) params.set('menuId', menuId)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.toString()
  const key = `${restaurantId}:${query}:${historyRetry}`

  useEffect(() => {
    if (status !== 'ready' || !token || !restaurantId || invalid) return
    const controller = new AbortController()
    const { signal } = controller
    const base = `/api/owner/restaurants/${restaurantId}`
    async function load() {
      try {
        const [menus, records] = await Promise.all([
          ownerRequest<Menu[]>(`${base}/menus`, token!, { signal }),
          ownerRequest<Production[]>(`${base}/production/history?${query}`, token!, { signal }),
        ])
        if (!signal.aborted) setResult({ key, menus, records })
      } catch {
        if (!signal.aborted) setResult({ key, menus: [], records: [], error: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [token, restaurantId, invalid, query, key, status])

  const current = result?.key === key ? result : undefined
  const menus = result?.key.startsWith(`${restaurantId}:`) ? result.menus : []
  const records = current?.records ?? []
  const error = restaurantError || current?.error
  const loading = !signedOut && !error && (!profile || Boolean(restaurant && !invalid && !current))
  const noRestaurant = Boolean(profile && !restaurant)
  const filtered = Boolean(query)
  const showFilters = Boolean(restaurant && !error && (invalid || filtered || result?.records.length || (profile && profile.restaurants.length > 1)))
  const totals = records.reduce((sum, row) => ({
    produced: sum.produced + row.producedQuantity,
    sold: sum.sold + row.soldQuantity,
    surplus: sum.surplus + row.surplusQuantity,
  }), { produced: 0, sold: 0, surplus: 0 })

  const quantities = (row: typeof totals, showUnit = false) => (
    <dl className="production-quantities">
      {([['Diproduksi', row.produced], ['Terjual reguler', row.sold], ['Surplus', row.surplus]] as const).map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{number(value)}{showUnit && <small>porsi</small>}</dd></div>
      ))}
    </dl>
  )

  return (
    <MenuShell restaurant={restaurant?.name ?? ''} location={restaurant?.address} active="production">
      <div className="op-page production-history">
        <header className="op-header"><div>
          <h1>{noRestaurant ? 'Buat profil restoran terlebih dahulu' : 'Histori Produksi'}</h1>
          {noRestaurant ? <p className="op-lead">Siapkan profil restoran, lalu kelola menu dan produksi.</p>
            : showFilters && <p className="op-lead">Arsip catatan produksi, diurutkan dari tanggal terbaru.</p>}
        </div></header>

        {signedOut && <section className="op-card op-empty">
          <h2>Masuk sebagai pemilik restoran</h2><Link className="rp-btn rp-btn--primary" href="/login/">Masuk</Link>
        </section>}
        {noRestaurant && <OwnerNoRestaurant />}

        {showFilters && <section className="op-card production-filters" aria-labelledby="production-filters-title">
          <h2 id="production-filters-title">Filter catatan</h2>
          <Select label="Menu" value={menuId} onChange={setMenuId} options={[{ value: '', label: 'Semua menu' }, ...menus.map(menu => ({ value: String(menu.menuId), label: menu.name }))]} />
          <div className="production-dates">
            <Field label="Dari tanggal" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} />
            <Field label="Sampai tanggal" type="date" value={to} min={from || undefined} error={invalid ? rangeError : undefined} onChange={(event) => setTo(event.target.value)} />
          </div>
          <button className="rp-btn rp-btn--secondary rp-btn--block" type="button" onClick={() => { setMenuId(''); setFrom(''); setTo('') }}>
            Reset Filter
          </button>
        </section>}

        {loading && <StateBlock variant="loading" title="Memuat catatan produksi..." />}
        {error && <>
          <StateBlock variant="error" title="Histori produksi belum dapat dimuat." />
          <button className="rp-btn rp-btn--primary" type="button" onClick={() => {
            if (restaurantError) {
              void refresh()
            } else setHistoryRetry((value) => value + 1)
          }}>Coba Lagi</button>
        </>}
        {invalid && !error && <>
          <StateBlock variant="error" title={rangeError} />
          <p className="production-note">Perbaiki rentang tanggal untuk menampilkan ringkasan dan catatan.</p>
        </>}
        {current && !current.error && !invalid && (records.length ? (
          <>
            <section className="op-card op-card--tint production-totals" aria-label="Ringkasan produksi">
              {quantities(totals, true)}
            </section>
            <p className="production-note">Total dari {number(records.length)} catatan produksi sesuai filter.</p>
            <section className="op-card production-records" aria-labelledby="production-records-title">
              <h2 id="production-records-title">Daftar catatan</h2>
              <ul>{records.map((row) => <li key={row.productionRecordId}>
                <time dateTime={row.productionDate}>{dateFormat.format(new Date(row.productionDate))}</time>
                <h3>{menus.find((menu) => menu.menuId === row.menuId)?.name ?? `Menu #${row.menuId}`}</h3>
                {quantities({ produced: row.producedQuantity, sold: row.soldQuantity, surplus: row.surplusQuantity })}
              </li>)}</ul>
            </section>
          </>
        ) : (
          <section className="op-card op-empty" aria-labelledby="production-empty-title">
            <span className="op-empty__icon"><Icon name="receipt" /></span>
            <h2 id="production-empty-title">Belum ada catatan produksi</h2>
            <p>Ubah filter atau catat produksi melalui halaman Menu &amp; Produksi.</p>
            <Link className="rp-btn rp-btn--primary rp-btn--block" href={menuUrl}>Catat Produksi</Link>
          </section>
        ))}
        {((current && !current.error && records.length > 0) || invalid) && !error &&
          <Link className="rp-btn rp-btn--primary rp-btn--block" href={menuUrl}>Catat Produksi</Link>}
      </div>
    </MenuShell>
  )
}
